@echo off
chcp 65001 >nul
echo ========================================
echo Экспорт Docker образа
echo ========================================
echo.

cd /d "%~dp0"

echo Проверка Docker...
docker info >nul 2>&1
if errorlevel 1 (
    echo ОШИБКА: Docker Desktop не запущен!
    pause
    exit /b 1
)

echo.
echo Поиск образа...
docker-compose build >nul 2>&1

REM Получаем имя образа из docker-compose
for /f "tokens=*" %%i in ('docker-compose config ^| findstr "image:"') do (
    set IMAGE_LINE=%%i
)

REM Если образ не указан явно, используем имя проекта
set IMAGE_NAME=knowledge-base-knowledge-base:latest

REM Проверяем, существует ли образ
docker images %IMAGE_NAME% >nul 2>&1
if errorlevel 1 (
    echo Поиск образа по имени проекта...
    for /f "tokens=1" %%i in ('docker images --format "{{.Repository}}:{{.Tag}}" ^| findstr "knowledge-base"') do (
        set IMAGE_NAME=%%i
        goto :found
    )
    echo.
    echo Образ не найден. Сначала соберите образ:
    echo   docker-compose build
    echo.
    pause
    exit /b 1
)
:found

echo Найден образ: %IMAGE_NAME%
echo.

set /p FILENAME="Введите имя файла для сохранения (по умолчанию: knowledge-base-image.tar): "
if "%FILENAME%"=="" set FILENAME=knowledge-base-image.tar

if not "%FILENAME:~-4%"==".tar" set FILENAME=%FILENAME%.tar

echo.
echo Сохранение образа в файл: %FILENAME%
echo Это может занять несколько минут...
echo.

docker save -o "%FILENAME%" %IMAGE_NAME%

if errorlevel 1 (
    echo.
    echo ОШИБКА при сохранении образа!
    pause
    exit /b 1
)

echo.
echo ✅ Образ успешно сохранен в файл: %FILENAME%
echo.
for %%A in ("%FILENAME%") do echo Размер файла: %%~zA байт (%%~zA / 1024 / 1024 МБ)
echo.
echo Для загрузки образа на другом компьютере используйте:
echo   docker load -i %FILENAME%
echo.
pause

