@echo off
chcp 65001 >nul
title Music Remote — Stop All Services
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0stop-music-remote.ps1"
