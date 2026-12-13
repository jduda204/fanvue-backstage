' Starts the Backstage tray app with no console window.
' Shortcuts point here, so a double click looks like a normal program.

Option Explicit

Dim shell, base, command

Set shell = CreateObject("WScript.Shell")
base = Left(WScript.ScriptFullName, InStrRev(WScript.ScriptFullName, "\"))

command = "powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -WindowStyle Hidden " & _
          "-File """ & base & "backstage.ps1"""

' 0 = hidden window, False = do not wait for it
shell.Run command, 0, False
