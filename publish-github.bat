@echo off
title Publish AetherIDE to GitHub (Aetherdev.pro)
cd /d "%~dp0"

where git >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Git is not installed or not in PATH!
  echo Download it from: https://git-scm.com
  pause
  exit /b 1
)

echo === 1. Checking GitHub CLI Auth ===
gh auth status
if errorlevel 1 (
  echo Please log in to GitHub CLI first:
  gh auth login
)

echo === 2. Initializing Git Repository ===
git init
git add .
git commit -m "feat: AetherIDE v1.0.0 Winter Desktop Edition"
git branch -M main

echo === 3. Creating and Pushing GitHub Repo ===
gh repo create AetherIDE --public --source=. --remote=origin --push
pause
