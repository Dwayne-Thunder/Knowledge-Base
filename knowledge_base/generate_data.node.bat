@echo off
chcp 65001 >nul
echo ========================================
echo Генерация данных базы знаний (Node.js)
echo ========================================
echo.
cd /d "%~dp0"

echo Проверка Node.js...
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ОШИБКА: Node.js не найден в системе!
    echo Пожалуйста, установите Node.js с https://nodejs.org/
    echo.
    pause
    exit /b 1
)

node --version
echo.

REM Проверяем наличие package.json и устанавливаем зависимости
if exist "package.json" (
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
)

echo Запуск генерации данных...
node generateData.js
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo Ошибка при выполнении генерации данных.
    echo.
    pause
    exit /b 1
)

echo.
echo ========================================
echo Генерация завершена!
echo ========================================
pause
