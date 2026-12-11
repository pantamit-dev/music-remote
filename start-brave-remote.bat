@echo off
start "" "%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe" --remote-debugging-port=9222 --user-data-dir="%LOCALAPPDATA%\BraveSoftware\Brave-Browser\User Data Remote" https://www.youtube.com
