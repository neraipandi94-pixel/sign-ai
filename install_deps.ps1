$py = "$PSScriptRoot\backend\.venv\Scripts\python.exe"
Set-Location "$PSScriptRoot\backend"
& $py -m pip install fastapi==0.115.12 "uvicorn[standard]==0.34.0" python-multipart==0.0.20 "pydantic>=2.10.6,<3" "numpy>=1.26.4" "scikit-learn==1.6.1" joblib av faster-whisper==1.2.1 --no-cache-dir
Write-Host "INSTALL DONE"
