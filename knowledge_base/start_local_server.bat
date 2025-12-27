@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================
echo База знаний - Запуск (Node.js)
echo ========================================
echo.

REM Проверяем наличие Node.js
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ОШИБКА: Node.js не найден в системе!
    echo Пожалуйста, установите Node.js с https://nodejs.org/
    pause
    exit /b 1
)

echo Проверка Node.js...
node --version
echo.

REM Проверяем наличие package.json
if not exist "package.json" (
    echo ОШИБКА: package.json не найден!
    pause
    exit /b 1
)

REM Устанавливаем зависимости, если node_modules не существует
if not exist "node_modules" (
    echo Установка зависимостей...
    call npm install
    if %ERRORLEVEL% NEQ 0 (
        echo ОШИБКА: Не удалось установить зависимости!
        pause
        exit /b 1
    )
    echo.
)

REM Проверяем наличие данных
if not exist "data\files.json" (
    echo Данные не найдены. Запускаем генерацию...
    if exist "generateData.js" (
        call node generateData.js
        if %ERRORLEVEL% NEQ 0 (
            echo Предупреждение: Не удалось сгенерировать данные. Продолжаем...
        )
    )
    echo.
)

REM Проверяем, что порт 5000 свободен
netstat -ano | findstr ":5000" >nul
if not errorlevel 1 (
    echo ВНИМАНИЕ: Порт 5000 уже занят!
    echo Остановите другой процесс на этом порту или измените порт в server.js
    echo.
    netstat -ano | findstr ":5000"
    echo.
    pause
    exit /b 1
)

echo Запуск сервера...
echo Сервер будет доступен по адресу: http://localhost:5000
echo.
echo Для остановки сервера нажмите Ctrl+C
echo.
echo ========================================

REM Запускаем сервер
node server.js

pause

