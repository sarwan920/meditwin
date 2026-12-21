param(
  [string]$PortName = "COM8",
  [int]$BaudRate = 115200,
  [string]$ServerBase = "http://localhost:3000",
  [int]$BridgeCmdPort = 3001
)

$ProgressPreference = 'SilentlyContinue'
$HeartbeatUrl = "$ServerBase/api/arduino/heartbeat"
$CommandUrl   = "$ServerBase/api/arduino/command"

Write-Host "=== MediTwin Instant Serial Bridge (v2.1) ==="
Write-Host "Serial: $PortName @ $BaudRate baud"
Write-Host "Instant Command Listener: http://127.0.0.1:$BridgeCmdPort/cmd"
Write-Host "Dashboard API: $HeartbeatUrl"

# Start local HTTP listener for instant (<15ms) commands from Nuxt server
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$BridgeCmdPort/")
$listener.Start()
$ctxTask = $listener.GetContextAsync()

function Notify-Disconnect {
  try {
    Invoke-RestMethod -Uri $CommandUrl -Method Post -ContentType 'application/json' -Body '{"action":"disconnect"}' -TimeoutSec 1 | Out-Null
    Write-Host "[BRIDGE] Notified dashboard: OFFLINE"
  } catch {}
}

function Parse-Heartbeat {
  param([string]$Line, [string]$Port)
  $body = $Line.Substring(3).Trim()
  $payload = @{
    deviceId  = "meditwin-uno-01"
    board     = "Arduino UNO R4 WiFi"
    mode      = "PYTHON_BRIDGE"
    port      = $Port
    fwVersion = "2.1.0"
  }
  foreach ($part in $body.Split(',')) {
    $idx = $part.IndexOf('=')
    if ($idx -le 0) { continue }
    $k = $part.Substring(0, $idx).Trim()
    $v = $part.Substring($idx + 1).Trim()
    switch ($k) {
      "uptime" { $payload["uptimeSec"] = [int]$v }
      "amIr"   { $payload["amIr"] = [int]$v }
      "pmIr"   { $payload["pmIr"] = [int]$v }
      "amPill" { $payload["amPill"] = ($v -eq "1") }
      "pmPill" { $payload["pmPill"] = ($v -eq "1") }
      "buzz"   { $payload["buzzerOn"] = ($v -eq "1") }
      "led"    { $payload["ledState"] = $v }
      "board"  { $payload["board"] = $v }
      "fw"     { $payload["fwVersion"] = $v }
    }
  }
  return $payload
}

function Service-IncomingHttpCommand {
  param($SerialPortRef)
  if (-not $script:ctxTask.IsCompleted) { return }
  try {
    $ctx = $script:ctxTask.GetAwaiter().GetResult()
    $reader = New-Object System.IO.StreamReader($ctx.Request.InputStream, $ctx.Request.ContentEncoding)
    $cmdText = $reader.ReadToEnd().Trim()
    $reader.Close()

    $ok = $false
    if ($null -ne $SerialPortRef -and $SerialPortRef.IsOpen -and -not [string]::IsNullOrWhiteSpace($cmdText)) {
      try {
        $SerialPortRef.WriteLine($cmdText)
        Write-Host "[INSTANT -> ARDUINO] $cmdText"
        $ok = $true
      } catch {
        Write-Host "[BRIDGE] Write failed: $($_.Exception.Message)"
      }
    }

    $respJson = if ($ok) { '{"ok":true}' } else { '{"ok":false}' }
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($respJson)
    $ctx.Response.StatusCode = if ($ok) { 200 } else { 503 }
    $ctx.Response.ContentType = "application/json"
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $ctx.Response.Close()
  } catch {
    # Ignore listener socket glitch
  } finally {
    $script:ctxTask = $script:listener.GetContextAsync()
  }
}

try {
  while ($true) {
    # Fast port presence check while waiting for USB plug-in
    $ports = [System.IO.Ports.SerialPort]::GetPortNames()
    if ($ports -notcontains $PortName) {
      Service-IncomingHttpCommand -SerialPortRef $null
      Start-Sleep -Milliseconds 250
      continue
    }

    $sp = $null
    $serialBuf = ""
    $lastPortCheck = [DateTime]::UtcNow

    try {
      $sp = New-Object System.IO.Ports.SerialPort $PortName, $BaudRate, 'None', 8, 'One'
      $sp.ReadTimeout = 100
      $sp.WriteTimeout = 250
      $sp.NewLine = "`n"
      $sp.DtrEnable = $true
      $sp.RtsEnable = $true
      $sp.Open()
      Write-Host "[BRIDGE] Connected to $PortName! Instant relay active."

      # Immediately announce ONLINE before first heartbeat line finishes
      try {
        $initJson = (@{
          deviceId  = "meditwin-uno-01"
          board     = "Arduino UNO R4 WiFi"
          mode      = "PYTHON_BRIDGE"
          port      = $PortName
          fwVersion = "2.1.0"
          uptimeSec = 0
          ledState  = "ONLINE"
        } | ConvertTo-Json -Compress)
        Invoke-RestMethod -Uri $HeartbeatUrl -Method Post -ContentType 'application/json' -Body $initJson -TimeoutSec 1 | Out-Null
      } catch {}

      while ($sp.IsOpen) {
        # 1. Service instant HTTP commands from Nuxt (sub-20ms!)
        Service-IncomingHttpCommand -SerialPortRef $sp

        # 2. Drain any available serial bytes non-blocking
        if ($sp.BytesToRead -gt 0) {
          $chunk = $sp.ReadExisting()
          $serialBuf += $chunk
          while ($serialBuf.Contains("`n")) {
            $nl = $serialBuf.IndexOf("`n")
            $line = $serialBuf.Substring(0, $nl).Trim()
            $serialBuf = $serialBuf.Substring($nl + 1)
            if ([string]::IsNullOrWhiteSpace($line)) { continue }

            $payload = $null
            if ($line.StartsWith("HB:")) {
              $payload = Parse-Heartbeat -Line $line -Port $PortName
            } elseif ($line -match '^(EVT|ACK|PONG|BOOT):') {
              Write-Host "[ARDUINO -> BRIDGE] $line"
              $payload = @{
                deviceId = "meditwin-uno-01"
                board    = "Arduino UNO R4 WiFi"
                mode     = "PYTHON_BRIDGE"
                port     = $PortName
                event    = $line
              }
            }

            if ($null -ne $payload) {
              try {
                $json = $payload | ConvertTo-Json -Compress
                $resp = Invoke-RestMethod -Uri $HeartbeatUrl -Method Post -ContentType 'application/json' -Body $json -TimeoutSec 2
                if ($resp -and $resp.commands -and $resp.commands.Count -gt 0) {
                  foreach ($cmd in $resp.commands) {
                    Write-Host "[QUEUED -> ARDUINO] $cmd"
                    $sp.WriteLine($cmd)
                  }
                }
              } catch {}
            }
          }
        }

        # 3. Every 250ms verify USB port wasn't physically unplugged
        if (([DateTime]::UtcNow - $lastPortCheck).TotalMilliseconds -ge 250) {
          $lastPortCheck = [DateTime]::UtcNow
          $livePorts = [System.IO.Ports.SerialPort]::GetPortNames()
          if ($livePorts -notcontains $PortName) {
            throw "USB device $PortName unplugged"
          }
        }

        Start-Sleep -Milliseconds 15
      }
    } catch {
      Write-Host "[BRIDGE] Disconnected from $PortName ($($_.Exception.Message))."
      Notify-Disconnect
      Start-Sleep -Milliseconds 250
    } finally {
      if ($null -ne $sp) {
        try { if ($sp.IsOpen) { $sp.Close() } } catch {}
        try { $sp.Dispose() } catch {}
      }
    }
  }
} finally {
  if ($listener.IsListening) { $listener.Stop() }
  $listener.Close()
}
