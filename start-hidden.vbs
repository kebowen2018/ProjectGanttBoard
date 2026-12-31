' Project Gantt Board - hidden launcher with auto-restart on crash
Option Explicit
Dim sh, fso, dir, port, nodeBin, cmd, line, f

Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)

port = "8080"
If fso.FileExists(dir & "\port.txt") Then
  Set f = fso.OpenTextFile(dir & "\port.txt", 1)
  line = CleanStr(f.ReadAll)
  f.Close
  If IsNumeric(line) Then port = CStr(CLng(line))
End If

nodeBin = "node.exe"
If fso.FileExists(dir & "\node_path.txt") Then
  Set f = fso.OpenTextFile(dir & "\node_path.txt", 1)
  line = CleanStr(f.ReadAll)
  f.Close
  If Len(line) > 0 Then nodeBin = line
End If

cmd = """" & nodeBin & """ """ & dir & "\server.js"" --port " & port

' stop.flag is created by stop-service.bat before terminating this launcher,
' so the watchdog loop will never restart the old server after an uninstall/upgrade.
Do While True
  If fso.FileExists(dir & "\stop.flag") Then Exit Do
  sh.Run cmd, 0, True
  WScript.Sleep 3000
Loop

Function CleanStr(s)
  CleanStr = Trim(Replace(Replace(s, vbCr, ""), vbLf, ""))
End Function
