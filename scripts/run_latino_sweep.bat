@echo off
cd /d "C:\Users\Mayco\Documents\Lead-Forge"
if not exist logs mkdir logs
npm run sweep:latino-construction >> logs\latino_sweep_%date:~-4,4%%date:~-10,2%%date:~-7,2%.log 2>&1
