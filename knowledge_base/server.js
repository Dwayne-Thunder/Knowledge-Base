const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');
const crypto = require('crypto');
const AdmZip = require('adm-zip');
const cors = require('cors');
const multer = require('multer');
const db = require('./database');
const markdown = require('markdown-it')({
    html: true,
    linkify: true,
    typographer: true
});

const { convertToMarkdown } = require('./convertToMd');
const { convertAllFilesToMd } = require('./convertAllToMd');

const app = express();
const isDevelopment = process.env.NODE_ENV !== 'production';

// Логирование запросов в режиме разработки
if (isDevelopment) {
    app.use((req, res, next) => {
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
        next();
    });
}

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Пути к директориям
const BASE_DIR = __dirname;
const DATA_DIR = path.join(BASE_DIR, 'data');
const STATIC_DIR = path.join(BASE_DIR, 'static');
const TEMPLATES_DIR = path.join(BASE_DIR, 'templates');
const RDY_FILES_DIR = path.join(BASE_DIR, 'rdy_files');
const PPTX_IMAGES_DIR = path.join(BASE_DIR, 'pptx_images');

// Определяем путь к исходным файлам
let ORIGINAL_SRC_FILES_DIR;
if (fsSync.existsSync('/app/src_files')) {
    ORIGINAL_SRC_FILES_DIR = '/app/src_files';
} else if (fsSync.existsSync(path.join(BASE_DIR, '..', 'src_files'))) {
    ORIGINAL_SRC_FILES_DIR = path.join(BASE_DIR, '..', 'src_files');
} else if (fsSync.existsSync(path.join(BASE_DIR, 'src_files'))) {
    ORIGINAL_SRC_FILES_DIR = path.join(BASE_DIR, 'src_files');
} else {
    ORIGINAL_SRC_FILES_DIR = path.join(BASE_DIR, '..', 'src_files');
}

const USER_CREATED_FILES_DIR = path.join(BASE_DIR, 'user_created');
const UPLOAD_TEMP_DIR = path.join(BASE_DIR, 'uploads_temp');

// Настройка multer для загрузки файлов
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        // Создаем временную директорию, если её нет
        if (!fsSync.existsSync(UPLOAD_TEMP_DIR)) {
            fsSync.mkdirSync(UPLOAD_TEMP_DIR, { recursive: true });
        }
        cb(null, UPLOAD_TEMP_DIR);
    },
    filename: function (req, file, cb) {
        // Сохраняем оригинальное имя файла с timestamp для уникальности
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + '-' + file.originalname);
    }
});

// Фильтр файлов - разрешаем только определенные типы
const fileFilter = (req, file, cb) => {
    const allowedExtensions = ['.pdf', '.docx', '.doc', '.txt', '.md', '.xlsx', '.xls', '.pptx', '.ppt', '.json', '.js', '.py', '.java', '.cpp', '.c', '.h', '.html', '.css', '.xml', '.csv'];
    const ext = path.extname(file.originalname).toLowerCase();
    
    if (allowedExtensions.includes(ext) || ext === '') {
        cb(null, true);
    } else {
        cb(new Error(`Тип файла ${ext} не поддерживается. Разрешены: ${allowedExtensions.join(', ')}`), false);
    }
};

const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 50 * 1024 * 1024 // 50MB максимум
    }
});

// Создаем директории если их нет и инициализируем БД
async function ensureDirectories() {
    const dirs = [DATA_DIR, STATIC_DIR, RDY_FILES_DIR, PPTX_IMAGES_DIR, USER_CREATED_FILES_DIR, UPLOAD_TEMP_DIR];
    for (const dir of dirs) {
        try {
            await fs.mkdir(dir, { recursive: true });
        } catch (error) {
            // Игнорируем ошибки
        }
    }
    
    // Инициализируем базу данных
    db.initialize();
}

// Статические файлы
app.use('/static', express.static(STATIC_DIR));
app.use('/js', express.static(path.join(BASE_DIR, 'js'))); // Для data.js

// Загрузка данных о файлах из SQLite
function loadFilesData() {
    return db.loadFilesData();
}

// Получение версии CSS файла
function getCssVersion() {
    const cssPath = path.join(STATIC_DIR, 'css', 'styles.css');
    try {
        if (fsSync.existsSync(cssPath)) {
            const stats = fsSync.statSync(cssPath);
            return Math.floor(stats.mtimeMs / 1000);
        }
    } catch (error) {
        // Игнорируем ошибки
    }
    return 1;
}

// Функция для проверки и конвертации файлов
async function checkAndConvertFiles() {
    try {
        if (fsSync.existsSync(ORIGINAL_SRC_FILES_DIR)) {
            const convertedCount = await convertAllFilesToMd(ORIGINAL_SRC_FILES_DIR, RDY_FILES_DIR, false);
            if (convertedCount > 0) {
                console.log(`[Автопроверка] Конвертировано новых файлов: ${convertedCount}`);
            }
            return convertedCount;
        } else {
            console.log(`[Автопроверка] Директория ${ORIGINAL_SRC_FILES_DIR} не найдена`);
            return 0;
        }
    } catch (error) {
        console.error(`[Автопроверка] Ошибка: ${error.message}`);
        return 0;
    }
}

// Запускаем периодическую проверку файлов
function startPeriodicCheck() {
    setTimeout(async () => {
        while (true) {
            await checkAndConvertFiles();
            await new Promise(resolve => setTimeout(resolve, 30000)); // 30 секунд
        }
    }, 5000); // Задержка 5 секунд при старте
    console.log('Запущена автоматическая проверка новых файлов каждые 30 секунд');
}

startPeriodicCheck();

// Главная страница
app.get('/', async (req, res, next) => {
    try {
        const templatePath = path.join(TEMPLATES_DIR, 'index.html');
        let html = await fs.readFile(templatePath, 'utf-8');
        
        // Заменяем шаблонные переменные
        const cssVersion = getCssVersion();
        html = html.replace(/\{\{ css_version \}\}/g, cssVersion);
        
        res.send(html);
    } catch (error) {
        next(error);
    }
});

// Вспомогательные функции для работы с путями
function normalizePath(filepath) {
    if (!filepath) return '';
    let normalized = filepath.replace(/\\/g, '/');
    // Убираем ведущие слеши
    normalized = normalized.replace(/^\/+/, '');
    // Убираем префиксы src_files/ и rdy_files/
    if (normalized.startsWith('src_files/')) {
        normalized = normalized.substring(10);
    } else if (normalized.startsWith('rdy_files/')) {
        normalized = normalized.substring(10);
    }
    return normalized;
}

function decodeFilePath(filepath) {
    try {
        return decodeURIComponent(filepath);
    } catch (e) {
        // Если декодирование не удалось, возвращаем исходный путь
        return filepath;
    }
}

// Функция для добавления якорей к заголовкам и генерации TOC
function addAnchorsToHeadings(html) {
    // Извлекаем заголовки и создаем якоря
    const headingRegex = /<h([1-6])[^>]*>(.*?)<\/h[1-6]>/gi;
    const headings = [];
    let match;
    let headingCounter = 0;
    
    html = html.replace(headingRegex, (fullMatch, level, content) => {
        headingCounter++;
        // Удаляем HTML теги из содержимого заголовка для ID
        const cleanContent = content.replace(/<[^>]+>/g, '').trim();
        const id = `heading-${headingCounter}-${cleanContent.toLowerCase()
            .replace(/[^a-zа-яё0-9]+/g, '-')
            .replace(/^-|-$/g, '')}`;
        
        headings.push({ level: parseInt(level), id, content: cleanContent });
        
        return `<h${level} id="${id}">${content}<a href="#${id}" class="heading-anchor" aria-label="Ссылка на раздел"><i class="fas fa-link"></i></a></h${level}>`;
    });
    
    // Возвращаем HTML и массив заголовков
    return { html, headings };
}

// Генерация HTML для боковой панели навигации (TOC)
function generateTOC(headings) {
    if (!headings || headings.length === 0) {
        return '';
    }
    
    let tocHtml = '<nav class="toc-sidebar" id="tocSidebar"><div class="toc-header"><i class="fas fa-list"></i> Содержание</div><ul class="toc-list">';
    let currentLevel = 0;
    
    headings.forEach(heading => {
        const level = heading.level;
        const indent = (level - 1) * 20;
        
        if (level > currentLevel) {
            // Открываем новый вложенный список
            for (let i = currentLevel; i < level; i++) {
                if (i > 0) {
                    tocHtml += '<ul>';
                }
            }
        } else if (level < currentLevel) {
            // Закрываем вложенные списки
            for (let i = currentLevel; i > level; i--) {
                tocHtml += '</ul></li>';
            }
        }
        
        tocHtml += `<li class="toc-item toc-level-${level}"><a href="#${heading.id}" class="toc-link" data-heading="${heading.id}">${heading.content}</a>`;
        currentLevel = level;
    });
    
    // Закрываем все открытые списки
    for (let i = currentLevel; i > 0; i--) {
        tocHtml += '</li></ul>';
    }
    
    tocHtml += '</nav>';
    return tocHtml;
}

function findFileInfo(filesData, filepath, fileId) {
    let fileInfo = null;
    let normalizedPath = normalizePath(filepath);
    
    console.log(`[findFileInfo] Поиск файла: filepath=${filepath}, fileId=${fileId}`);
    
    if (fileId) {
        fileInfo = filesData.find(f => f.id === fileId);
        if (fileInfo && fileInfo.path) {
            normalizedPath = normalizePath(fileInfo.path);
            console.log(`[findFileInfo] Найден по fileId: ${fileInfo.name}, path: ${fileInfo.path}`);
        } else {
            console.warn(`[findFileInfo] Файл с fileId=${fileId} не найден в базе данных`);
        }
    }
    
    if (!fileInfo) {
        const normalized = normalizePath(filepath);
        const filename = path.basename(filepath);
        const filenameWithoutExt = path.basename(filepath, path.extname(filepath));
        
        console.log(`[findFileInfo] Поиск по пути: normalized=${normalized}, filename=${filename}`);
        
        fileInfo = filesData.find(f => {
            const fPath = normalizePath(f.path || '');
            const fName = f.name || '';
            const fNameWithoutExt = path.basename(fName, path.extname(fName));
            
            // Точное совпадение пути
            if (fPath === normalized || normalized === fPath) {
                return true;
            }
            
            // Совпадение имени файла
            if (fName === filename || fName === filenameWithoutExt) {
                return true;
            }
            
            // Совпадение базового имени
            if (path.basename(fPath) === filename || path.basename(fPath) === filenameWithoutExt) {
                return true;
            }
            
            // Совпадение имени без расширения
            if (fNameWithoutExt === filenameWithoutExt) {
                return true;
            }
            
            // Частичное совпадение пути
            if (fPath.includes(normalized) || normalized.includes(fPath)) {
                return true;
            }
            
            return false;
        });
        
        if (fileInfo && fileInfo.path) {
            normalizedPath = normalizePath(fileInfo.path);
            console.log(`[findFileInfo] Найден по пути: ${fileInfo.name}, path: ${fileInfo.path}`);
        } else {
            console.warn(`[findFileInfo] Файл не найден в базе данных по пути: ${filepath}`);
        }
    }
    
    return { fileInfo, filepath: normalizedPath };
}

/**
 * Извлекает слайды из PPTX файла как изображения
 * @param {string} pptxPath - Путь к PPTX файлу
 * @returns {Promise<Array>} Массив путей к изображениям слайдов
 */
async function extractPptxSlidesAsImages(pptxPath) {
    const pptxName = path.basename(pptxPath, path.extname(pptxPath));
    const outputDir = path.join(PPTX_IMAGES_DIR, pptxName);
    
    // Проверяем, есть ли уже извлеченные изображения
    if (fsSync.existsSync(outputDir)) {
        const files = await fs.readdir(outputDir);
        const imageFiles = files
            .filter(f => /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(f))
            .sort((a, b) => {
                const numA = parseInt(a.match(/\d+/)?.[0] || '0');
                const numB = parseInt(b.match(/\d+/)?.[0] || '0');
                return numA - numB;
            })
            .map(f => path.join(outputDir, f));
        
        if (imageFiles.length > 0) {
            return imageFiles;
        }
    }
    
    // Создаем директорию для изображений
    await fs.mkdir(outputDir, { recursive: true });
    
    try {
        // Открываем PPTX как ZIP архив
        const zip = new AdmZip(pptxPath);
        const zipEntries = zip.getEntries();
        
        // Извлекаем изображения из ppt/media/
        const images = [];
        let slideIndex = 0;
        
        for (const entry of zipEntries) {
            if (entry.entryName.startsWith('ppt/media/') && 
                /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(entry.entryName)) {
                const imageName = `slide_${slideIndex + 1}_${path.basename(entry.entryName)}`;
                const imagePath = path.join(outputDir, imageName);
                
                // Извлекаем изображение
                const imageData = entry.getData();
                await fs.writeFile(imagePath, imageData);
                
                images.push(imagePath);
                slideIndex++;
            }
        }
        
        // Если не нашли изображения в media, пробуем найти в других местах
        if (images.length === 0) {
            // Ищем все изображения в архиве
            for (const entry of zipEntries) {
                if (/\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(entry.entryName)) {
                    const imageName = `slide_${slideIndex + 1}_${path.basename(entry.entryName)}`;
                    const imagePath = path.join(outputDir, imageName);
                    
                    const imageData = entry.getData();
                    await fs.writeFile(imagePath, imageData);
                    
                    images.push(imagePath);
                    slideIndex++;
                }
            }
        }
        
        return images.sort();
    } catch (error) {
        console.error(`Ошибка при извлечении слайдов из PPTX: ${error.message}`);
        throw new Error(`Не удалось извлечь слайды: ${error.message}`);
    }
}

// Роут для просмотра файлов как Markdown
app.get('/view/*splat', async (req, res, next) => {
    try {
        let filepath = req.params.splat || req.path.replace('/view/', '');
        filepath = decodeFilePath(filepath);
        const fileId = req.query.file_id;
        
        const filesData = loadFilesData();
        const { fileInfo, filepath: normalizedPath } = findFileInfo(filesData, filepath, fileId);
        
        // PDF файлы открываем напрямую из src_files через download
        const fileExtension = path.extname(normalizedPath || filepath).toLowerCase();
        if (fileExtension === '.pdf') {
            // Перенаправляем на download роут для PDF файлов
            const downloadPath = encodeURIComponent(normalizedPath || filepath);
            const downloadUrl = `/download/${downloadPath}${fileId ? `?file_id=${fileId}` : ''}`;
            return res.redirect(downloadUrl);
        }
        
        // Определяем путь к файлу (может быть в rdy_files или user_created)
        let relativePath = normalizedPath;
        let baseDir = RDY_FILES_DIR;
        
        // Обрабатываем пути user_created/
        if (relativePath.startsWith('user_created/')) {
            relativePath = relativePath.substring(13); // Убираем 'user_created/'
            baseDir = USER_CREATED_FILES_DIR;
        } else if (relativePath.startsWith('rdy_files/user_created/')) {
            // Старый формат
            relativePath = relativePath.substring(24); // Убираем 'rdy_files/user_created/'
            baseDir = USER_CREATED_FILES_DIR;
        } else if (relativePath.startsWith('rdy_files/')) {
            relativePath = relativePath.substring(10); // Убираем 'rdy_files/'
            baseDir = RDY_FILES_DIR;
        }
        
        // Если путь не начинается с rdy_files/ или user_created/, но файл должен быть там, проверяем src_files
        if (!normalizedPath.startsWith('user_created/') && !normalizedPath.startsWith('rdy_files/user_created/') && !normalizedPath.startsWith('rdy_files/') && normalizedPath.startsWith('src_files/')) {
            // Для файлов из src_files ищем markdown версию в rdy_files
            const srcRelativePath = normalizedPath.substring(10); // Убираем 'src_files/'
            const mdFileName = path.basename(srcRelativePath, path.extname(srcRelativePath)) + '.md';
            const srcRelativeDir = path.dirname(srcRelativePath);
            relativePath = srcRelativeDir === '.' || srcRelativeDir === ''
                ? mdFileName
                : path.join(srcRelativeDir, mdFileName).replace(/\\/g, '/');
            baseDir = RDY_FILES_DIR;
        }
        
        // Формируем полный путь к файлу
        const filePath = path.resolve(baseDir, relativePath);
        const baseDirResolved = path.resolve(baseDir);
        
        console.log(`[view] normalizedPath: ${normalizedPath}`);
        console.log(`[view] relativePath: ${relativePath}`);
        console.log(`[view] filePath: ${filePath}`);
        console.log(`[view] baseDir: ${baseDirResolved}`);
        
        // Проверка безопасности
        if (!filePath.startsWith(baseDirResolved)) {
            console.error(`[view] Access denied: ${filePath} not in ${baseDirResolved}`);
            return res.status(403).json({ error: 'Access denied' });
        }
        
        // Проверка существования файла
        let finalPath = filePath;
        if (!fsSync.existsSync(finalPath) || !fsSync.statSync(finalPath).isFile()) {
            // Функция для рекурсивного поиска файла
            function findFileRecursively(dir, targetName) {
                try {
                    const entries = fsSync.readdirSync(dir, { withFileTypes: true });
                    for (const entry of entries) {
                        const fullPath = path.join(dir, entry.name);
                        if (entry.isFile() && entry.name === targetName) {
                            return fullPath;
                        }
                        if (entry.isDirectory()) {
                            const found = findFileRecursively(fullPath, targetName);
                            if (found) return found;
                        }
                    }
                } catch (error) {
                    // Игнорируем ошибки доступа
                }
                return null;
            }
            
            // Пытаемся найти файл по имени в разных местах
            const filenameMd = path.basename(relativePath);
            const filenameWithoutExt = path.basename(normalizedPath, path.extname(normalizedPath)) + '.md';
            
            const searchPaths = [
                filePath, // Оригинальный путь
                path.join(baseDir, filenameMd), // В корне базовой директории
                path.join(baseDir, filenameWithoutExt), // Без расширения в корне
                findFileRecursively(baseDir, filenameMd), // Рекурсивный поиск по имени
                findFileRecursively(baseDir, filenameWithoutExt) // Рекурсивный поиск без расширения
            ].filter(p => p !== null); // Убираем null значения
            
            let found = false;
            for (const searchPath of searchPaths) {
                if (searchPath && fsSync.existsSync(searchPath) && fsSync.statSync(searchPath).isFile()) {
                    finalPath = searchPath;
                    found = true;
                    console.log(`[view] Файл найден: ${finalPath}`);
                    break;
                }
            }
            
            if (!found) {
                // Если fileInfo есть, попробуем найти по его пути
                if (fileInfo && fileInfo.path) {
                    const infoPath = normalizePath(fileInfo.path);
                    let infoRelativePath = infoPath;
                    if (infoPath.startsWith('rdy_files/')) {
                        infoRelativePath = infoPath.substring(10);
                    } else if (infoPath.startsWith('user_created/')) {
                        infoRelativePath = infoPath.substring(13);
                        const infoFilePath = path.resolve(USER_CREATED_FILES_DIR, infoRelativePath);
                        if (fsSync.existsSync(infoFilePath) && fsSync.statSync(infoFilePath).isFile()) {
                            finalPath = infoFilePath;
                            found = true;
                            console.log(`[view] Файл найден по fileInfo.path: ${finalPath}`);
                        }
                    } else if (infoPath.startsWith('src_files/')) {
                        const srcRelativePath = infoPath.substring(10);
                        const mdFileName = path.basename(srcRelativePath, path.extname(srcRelativePath)) + '.md';
                        const srcRelativeDir = path.dirname(srcRelativePath);
                        infoRelativePath = srcRelativeDir === '.' || srcRelativeDir === ''
                            ? mdFileName
                            : path.join(srcRelativeDir, mdFileName).replace(/\\/g, '/');
                        const infoFilePath = path.resolve(RDY_FILES_DIR, infoRelativePath);
                        if (fsSync.existsSync(infoFilePath) && fsSync.statSync(infoFilePath).isFile()) {
                            finalPath = infoFilePath;
                            found = true;
                            console.log(`[view] Файл найден по fileInfo.path: ${finalPath}`);
                        }
                    }
                    if (!found && infoPath.startsWith('rdy_files/')) {
                        const infoFilePath = path.resolve(RDY_FILES_DIR, infoRelativePath);
                        if (fsSync.existsSync(infoFilePath) && fsSync.statSync(infoFilePath).isFile()) {
                            finalPath = infoFilePath;
                            found = true;
                            console.log(`[view] Файл найден по fileInfo.path: ${finalPath}`);
                        }
                    }
                }
                
                if (!found) {
                    console.warn(`[view] Файл не найден: ${filePath}`);
                    console.warn(`[view] normalizedPath: ${normalizedPath}`);
                    console.warn(`[view] relativePath: ${relativePath}`);
                    console.warn(`[view] fileInfo:`, fileInfo ? { id: fileInfo.id, name: fileInfo.name, path: fileInfo.path } : 'null');
                    console.warn(`[view] Искали в: ${RDY_FILES_DIR}`);
                    console.warn(`[view] Проверяемые пути:`, searchPaths);
                    return res.status(404).json({
                        error: `File not found: ${relativePath}`,
                        message: 'Файл не найден в папке rdy_files. Попробуйте запустить "Проверить файлы" для конвертации.'
                    });
                }
            }
        }
        
        // Определяем, является ли файл архивом
        const archiveExtensions = ['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2'];
        const originalExt = path.extname(normalizedPath).toLowerCase();
        const isArchive = archiveExtensions.includes(originalExt);
        
        let htmlContent = '';
        let originalMdContent = '';
        if (isArchive) {
            htmlContent = `
            <div style="text-align: center; padding: 60px 20px;">
                <i class="fas fa-file-archive" style="font-size: 80px; color: #95a5a6; margin-bottom: 20px;"></i>
                <h1>${path.basename(finalPath)}</h1>
                <p style="font-size: 18px; color: #7f8c8d; margin-top: 20px;">
                    Это архивный файл. Используйте кнопку "Скачать" для загрузки.
                </p>
            </div>
            `;
        } else {
            try {
                originalMdContent = await fs.readFile(finalPath, 'utf-8');
                let renderedHtml = markdown.render(originalMdContent);
                
                // Добавляем якоря к заголовкам и извлекаем их для TOC
                const { html, headings } = addAnchorsToHeadings(renderedHtml);
                htmlContent = html;
                
                // Генерируем боковую панель навигации
                fileTOC = generateTOC(headings);
            } catch (error) {
                console.error(`Ошибка при чтении файла ${finalPath}:`, error);
                htmlContent = `<div style="padding: 20px; color: #e74c3c;">
                    <h2>Ошибка при чтении файла</h2>
                    <p>Не удалось прочитать файл: ${path.basename(finalPath)}</p>
                    <p>Ошибка: ${error.message}</p>
                    <p>Попробуйте запустить "Проверить файлы" для повторной конвертации.</p>
                </div>`;
            }
        }
        
        // Формируем кнопки и редактор (упрощенная версия HTML страницы)
        const fileName = path.basename(finalPath);
        const downloadPath = encodeURIComponent(normalizedPath);
        const downloadUrl = `/download/${downloadPath}${fileId ? `?file_id=${fileId}` : ''}`;
        
        // Экранируем downloadUrl для безопасной вставки в JavaScript
        const downloadUrlEscaped = JSON.stringify(downloadUrl).slice(1, -1);
        const downloadFileNameEscaped = JSON.stringify(fileName).slice(1, -1);
        
        let buttonsHtml = `<div class="action-buttons"><a href="#" class="action-btn download-btn" onclick="downloadFile('${downloadUrlEscaped}', '${downloadFileNameEscaped}'); return false;"><i class="fas fa-download"></i> Скачать</a>`;
        
        if (!isArchive && fileInfo) {
            // Используем fileId из query параметра, если fileInfo.id отсутствует
            const actualFileId = fileInfo.id || fileId || '';
            const fileIdEscaped = actualFileId.replace(/'/g, "\\'");
            const fileNameEscaped = (fileInfo.name || fileName).replace(/'/g, "\\'");
            
            // Показываем кнопки редактирования и удаления только если есть ID
            if (actualFileId) {
                buttonsHtml += `<button onclick="toggleMarkdownEditor()" class="action-btn edit-btn" id="toggleEditBtn"><i class="fas fa-edit"></i> Редактировать</button>`;
                buttonsHtml += `<button onclick="deleteFile('${fileIdEscaped}', '${fileNameEscaped}')" class="action-btn delete-btn"><i class="fas fa-trash"></i> Удалить</button>`;
            }
            buttonsHtml += `</div>`;
            
            // Добавляем редактор для MD файлов только если есть ID
            let editorHtml = '';
            if (actualFileId) {
                const mdContentJson = JSON.stringify(originalMdContent);
                editorHtml = `
        <div id="markdownEditor" style="display: none;">
            <div class="editor-toolbar">
                <button onclick="saveMarkdown()" class="action-btn save-btn" style="background-color: #27ae60;"><i class="fas fa-save"></i> Сохранить</button>
                <button onclick="cancelMarkdownEdit()" class="action-btn cancel-btn" style="background-color: #95a5a6;"><i class="fas fa-times"></i> Отмена</button>
            </div>
            <textarea id="markdownTextarea" class="markdown-editor-textarea">${originalMdContent.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</textarea>
        </div>
        <script>
            const fileId = '${fileIdEscaped}';
            const originalContent = ${mdContentJson};
            
            function toggleMarkdownEditor() {
                const editor = document.getElementById('markdownEditor');
                const preview = document.getElementById('markdownPreview');
                const toggleBtn = document.getElementById('toggleEditBtn');
                if (editor.style.display === 'none') {
                    editor.style.display = 'block';
                    preview.style.display = 'none';
                    toggleBtn.innerHTML = '<i class="fas fa-eye"></i> Просмотр';
                } else {
                    editor.style.display = 'none';
                    preview.style.display = 'block';
                    toggleBtn.innerHTML = '<i class="fas fa-edit"></i> Редактировать';
                }
            }
            
            async function saveMarkdown() {
                if (!fileId || fileId === '' || fileId === 'undefined' || fileId === 'null') {
                    alert('Ошибка: ID файла не найден. Невозможно сохранить изменения.\\n\\nФайл может не быть зарегистрирован в базе данных. Попробуйте запустить "Проверить файлы" для обновления базы данных.');
                    console.error('saveMarkdown: fileId is invalid:', fileId);
                    return;
                }
                const textarea = document.getElementById('markdownTextarea');
                const content = textarea.value;
                console.log('saveMarkdown: Отправка запроса с fileId:', fileId);
                try {
                    const response = await fetch('/api/update/' + encodeURIComponent(fileId), {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ content: content })
                    });
                    const result = await response.json();
                    if (!response.ok) {
                        console.error('saveMarkdown: Ошибка ответа:', result);
                        alert('Ошибка при сохранении: ' + (result.error || result.message || 'Неизвестная ошибка') + '\\n\\nID файла: ' + fileId);
                        return;
                    }
                    alert('Файл успешно сохранен!');
                    window.location.reload();
                } catch (error) {
                    console.error('saveMarkdown: Исключение:', error);
                    alert('Ошибка при сохранении: ' + error.message + '\\n\\nID файла: ' + fileId);
                }
            }
            
            function cancelMarkdownEdit() {
                const textarea = document.getElementById('markdownTextarea');
                textarea.value = originalContent;
                toggleMarkdownEditor();
            }
            
            async function deleteFile(fileId, fileName) {
                if (!confirm('Вы уверены, что хотите удалить запись "' + fileName + '"?\\n\\nЭто действие нельзя отменить.')) {
                    return;
                }
                try {
                    const response = await fetch('/api/delete/' + fileId, { method: 'DELETE' });
                    const result = await response.json();
                    if (!response.ok) {
                        alert('Ошибка: ' + (result.error || 'Неизвестная ошибка'));
                        return;
                    }
                    alert(result.message || 'Запись успешно удалена');
                    window.location.href = '/';
                } catch (error) {
                    alert('Ошибка при удалении: ' + error.message);
                }
            }
        </script>`;
            }
            
            const htmlPage = `<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${fileName} - Просмотр</title>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/default.min.css">
    <style>
        * { box-sizing: border-box; }
        body { 
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; 
            line-height: 1.6; 
            margin: 0; 
            padding: 0; 
            background-color: #f5f5f5; 
            color: #333; 
        }
        .container-wrapper {
            max-width: 1200px;
            margin: 0 auto;
            padding: 20px;
        }
        .header-actions { 
            display: flex; 
            justify-content: space-between; 
            align-items: center; 
            margin-bottom: 20px; 
            flex-wrap: wrap; 
            gap: 10px; 
        }
        .action-buttons { display: flex; gap: 10px; flex-wrap: wrap; }
        .action-btn { 
            padding: 10px 20px; 
            border: none; 
            border-radius: 5px; 
            cursor: pointer; 
            text-decoration: none; 
            display: inline-flex; 
            align-items: center; 
            gap: 8px; 
            font-size: 14px; 
            font-weight: 500; 
            transition: all 0.2s; 
        }
        .action-btn:hover { transform: translateY(-2px); box-shadow: 0 4px 8px rgba(0,0,0,0.2); }
        .download-btn { background-color: #27ae60; color: white; }
        .edit-btn { background-color: #f39c12; color: white; }
        .delete-btn { background-color: #e74c3c; color: white; }
        .back-link { 
            display: inline-flex; 
            align-items: center; 
            gap: 8px; 
            color: #007bff; 
            text-decoration: none; 
            padding: 8px 16px; 
            background-color: #e3f2fd; 
            border-radius: 4px; 
        }
        .document { 
            background: white; 
            padding: 40px; 
            border-radius: 8px; 
            box-shadow: 0 2px 4px rgba(0,0,0,0.1); 
            word-wrap: break-word; 
            overflow-wrap: break-word; 
            overflow-x: auto; 
        }
        h1, h2, h3, h4, h5, h6 { 
            word-wrap: break-word; 
            overflow-wrap: break-word; 
            position: relative;
            scroll-margin-top: 80px;
        }
        h1 .heading-anchor, h2 .heading-anchor, h3 .heading-anchor,
        h4 .heading-anchor, h5 .heading-anchor, h6 .heading-anchor {
            display: inline-block;
            margin-left: 10px;
            opacity: 0;
            transition: opacity 0.2s;
            color: #007bff;
            font-size: 0.8em;
            text-decoration: none;
        }
        h1:hover .heading-anchor, h2:hover .heading-anchor, h3:hover .heading-anchor,
        h4:hover .heading-anchor, h5:hover .heading-anchor, h6:hover .heading-anchor {
            opacity: 1;
        }
        table { 
            border-collapse: collapse; 
            width: 100%; 
            margin: 20px 0; 
            table-layout: fixed; 
            word-wrap: break-word; 
            position: relative;
        }
        th, td { 
            border: 1px solid #ddd; 
            padding: 12px; 
            text-align: left; 
            word-wrap: break-word; 
        }
        th { background-color: #007bff; color: white; }
        /* Обертка для таблицы с адресами как в Excel */
        .table-wrapper {
            position: relative;
            overflow: auto;
            margin: 20px 0;
        }
        /* Строка с именами столбцов (как в Excel) */
        .column-header-row {
            display: flex;
            background-color: #f0f0f0;
            border: 1px solid #ddd;
            border-bottom: 2px solid #007bff;
        }
        .row-header-cell {
            min-width: 40px;
            width: 40px;
            background-color: #f0f0f0;
            border-right: 2px solid #007bff;
            border-bottom: 1px solid #ddd;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: bold;
            color: #333;
            font-size: 12px;
            flex-shrink: 0;
            user-select: none;
            -webkit-user-select: none;
            -moz-user-select: none;
            -ms-user-select: none;
        }
        .column-header-cell {
            flex: 1;
            min-width: 80px;
            padding: 8px;
            text-align: center;
            font-weight: bold;
            color: #333;
            font-size: 12px;
            border-right: 1px solid #ddd;
            user-select: none;
            -webkit-user-select: none;
            -moz-user-select: none;
            -ms-user-select: none;
        }
        .table-with-addresses {
            display: flex;
            flex-direction: column;
        }
        .table-row-with-address {
            display: flex;
        }
        .table-cell {
            flex: 1;
            min-width: 80px;
            border: 1px solid #ddd;
            padding: 12px;
            text-align: left;
            word-wrap: break-word;
            position: relative;
            background-color: white;
            user-select: text;
            -webkit-user-select: text;
            -moz-user-select: text;
            -ms-user-select: text;
        }
        .table-row-header {
            min-width: 40px;
            width: 40px;
            background-color: #f0f0f0;
            border-right: 2px solid #007bff;
            border-bottom: 1px solid #ddd;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: bold;
            color: #333;
            font-size: 12px;
            flex-shrink: 0;
            cursor: default;
            user-select: none;
            -webkit-user-select: none;
            -moz-user-select: none;
            -ms-user-select: none;
        }
        .table-header-cell {
            background-color: #007bff;
            color: white;
            font-weight: bold;
        }
        .table-header-cell.selected {
            background-color: #0056b3 !important;
        }
        /* Выделение диапазона ячеек */
        .table-cell.range-selected {
            background-color: #d4e8ff !important;
        }
        .table-cell.range-start {
            border-top: 2px solid #007bff;
            border-left: 2px solid #007bff;
        }
        .table-cell.range-end {
            border-bottom: 2px solid #007bff;
            border-right: 2px solid #007bff;
        }
        .markdown-editor-textarea { width: 100%; min-height: 600px; font-family: 'Courier New', monospace; font-size: 14px; padding: 15px; border: 2px solid #ddd; border-radius: 5px; }
    </style>
</head>
<body>
    <div class="container-wrapper">
        <div class="header-actions">
            <a href="javascript:history.back()" class="back-link"><i class="fas fa-arrow-left"></i> Назад</a>
            ${buttonsHtml}
        </div>
        ${!isArchive && fileInfo ? editorHtml : ''}
        <div class="document" id="markdownPreview">${htmlContent}</div>
    </div>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js"></script>
    <script>
        hljs.highlightAll();
        
        // Функция для принудительного скачивания файла
        async function downloadFile(url, filename) {
            try {
                const response = await fetch(url);
                if (!response.ok) {
                    throw new Error('Ошибка при загрузке файла: ' + response.statusText);
                }
                const blob = await response.blob();
                const blobUrl = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = blobUrl;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(blobUrl);
            } catch (error) {
                alert('Ошибка при скачивании файла: ' + error.message);
                console.error('Download error:', error);
            }
        }
        
        // Функция для преобразования номера столбца в буквенное обозначение (A, B, C, ..., Z, AA, AB, ...)
        function getColumnName(colIndex) {
            let result = '';
            colIndex++; // Начинаем с 1 вместо 0
            while (colIndex > 0) {
                colIndex--;
                result = String.fromCharCode(65 + (colIndex % 26)) + result;
                colIndex = Math.floor(colIndex / 26);
            }
            return result;
        }
        
        // Функция для добавления адресов к таблицам (как в Excel)
        function addTableAddresses() {
            const tables = document.querySelectorAll('table');
            tables.forEach((table, tableIndex) => {
                // Пропускаем таблицы, которые уже обработаны
                if (table.dataset.addressesAdded === 'true') {
                    return;
                }
                
                // Обертываем таблицу в контейнер
                const wrapper = document.createElement('div');
                wrapper.className = 'table-wrapper';
                table.parentNode.insertBefore(wrapper, table);
                
                // Создаем новую структуру таблицы с адресами
                const newTable = document.createElement('div');
                newTable.className = 'table-with-addresses';
                
                // Получаем все строки и ячейки
                const rows = table.querySelectorAll('tr');
                const maxCols = Math.max(...Array.from(rows).map(row => row.querySelectorAll('th, td').length));
                
                // Создаем строку с именами столбцов (A, B, C, ...)
                const headerRow = document.createElement('div');
                headerRow.className = 'column-header-row';
                
                // Пустая ячейка в углу
                const cornerCell = document.createElement('div');
                cornerCell.className = 'row-header-cell';
                headerRow.appendChild(cornerCell);
                
                // Ячейки с именами столбцов
                for (let i = 0; i < maxCols; i++) {
                    const colHeader = document.createElement('div');
                    colHeader.className = 'column-header-cell';
                    colHeader.textContent = getColumnName(i);
                    headerRow.appendChild(colHeader);
                }
                newTable.appendChild(headerRow);
                
                // Обрабатываем каждую строку таблицы
                rows.forEach((row, rowIndex) => {
                    const newRow = document.createElement('div');
                    newRow.className = 'table-row-with-address';
                    
                    // Добавляем номер строки слева
                    const rowHeader = document.createElement('div');
                    rowHeader.className = 'table-row-header';
                    rowHeader.textContent = (rowIndex + 1).toString();
                    newRow.appendChild(rowHeader);
                    
                    // Добавляем ячейки строки
                    const cells = row.querySelectorAll('th, td');
                    cells.forEach((cell) => {
                        const newCell = document.createElement('div');
                        newCell.className = 'table-cell';
                        if (cell.tagName === 'TH') {
                            newCell.classList.add('table-header-cell');
                        }
                        newCell.innerHTML = cell.innerHTML;
                        newRow.appendChild(newCell);
                    });
                    
                    // Заполняем пустые ячейки, если их меньше чем столбцов
                    for (let i = cells.length; i < maxCols; i++) {
                        const emptyCell = document.createElement('div');
                        emptyCell.className = 'table-cell';
                        newRow.appendChild(emptyCell);
                    }
                    
                    newTable.appendChild(newRow);
                });
                
                // Заменяем старую таблицу новой
                wrapper.appendChild(newTable);
                table.style.display = 'none';
                
                // Отмечаем таблицу как обработанную
                table.dataset.addressesAdded = 'true';
            });
        }
        
        // Добавляем адреса после загрузки страницы
        document.addEventListener('DOMContentLoaded', addTableAddresses);
        // Также вызываем сразу на случай, если DOM уже загружен
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', addTableAddresses);
        } else {
            addTableAddresses();
        }
    </script>
</body>
</html>`;
            
            return res.send(htmlPage);
        }
        
        // Простая версия для архивов
        const htmlPage = `<!DOCTYPE html>
<html lang="ru">
<head><meta charset="UTF-8"><title>${fileName} - Просмотр</title>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css">
<style>body{font-family:sans-serif;max-width:900px;margin:0 auto;padding:20px;}</style>
</head>
<body>
<div class="header-actions"><a href="javascript:history.back()">← Назад</a>${buttonsHtml}</div>
<div class="document">${htmlContent}</div>
</body>
</html>`;
        
        res.send(htmlPage);
    } catch (error) {
        next(error);
    }
});

// API: Получить все файлы с фильтрацией
app.get('/api/files', (req, res, next) => {
    try {
        const filesData = loadFilesData();
        let filteredFiles = [...filesData];
        
        // Фильтры
        const categories = Array.isArray(req.query.category) ? req.query.category : (req.query.category ? [req.query.category] : []);
        const tags = Array.isArray(req.query.tag) ? req.query.tag : (req.query.tag ? [req.query.tag] : []);
        const fileTypes = Array.isArray(req.query.type) ? req.query.type : (req.query.type ? [req.query.type] : []);
        const search = (req.query.search || '').trim();
        
        if (categories.length > 0) {
            filteredFiles = filteredFiles.filter(f => categories.includes(f.category));
        }
        if (tags.length > 0) {
            filteredFiles = filteredFiles.filter(f => tags.some(tag => (f.tags || []).includes(tag)));
        }
        if (fileTypes.length > 0) {
            filteredFiles = filteredFiles.filter(f => fileTypes.includes(f.type));
        }
        
        // Поиск
        if (search) {
            const searchWords = search.toLowerCase().split(/\s+/);
            filteredFiles = filteredFiles.filter(file => {
                const title = ((file.title || '') + ' ' + (file.name || '')).toLowerCase();
                const category = (file.category || '').toLowerCase();
                const tagsStr = (file.tags || []).join(' ').toLowerCase();
                const filePath = (file.path || '').toLowerCase();
                const description = (file.description || '').toLowerCase();
                const metadataText = [title, category, tagsStr, filePath, description].join(' ');
                
                const matchesMetadata = searchWords.every(word => metadataText.includes(word));
                const matchesContent = file.content ? searchWords.every(word => file.content.toLowerCase().includes(word)) : false;
                
                return matchesMetadata || matchesContent;
            });
        }
        
        // Пагинация
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 50;
        const offset = (page - 1) * limit;
        
        // Валидация параметров пагинации
        const validPage = Math.max(1, page);
        const validLimit = Math.min(Math.max(1, limit), 200); // Максимум 200 файлов на страницу
        const validOffset = (validPage - 1) * validLimit;
        
        const totalFiles = filteredFiles.length;
        const totalPages = Math.ceil(totalFiles / validLimit);
        const paginatedFiles = filteredFiles.slice(validOffset, validOffset + validLimit);
        
        const stats = {
            total: filesData.length,
            filtered: filteredFiles.length,
            categories: new Set(filesData.map(f => f.category).filter(Boolean)).size,
            tags: new Set(filesData.flatMap(f => f.tags || [])).size
        };
        
        res.json({ 
            files: paginatedFiles, 
            stats,
            pagination: {
                page: validPage,
                limit: validLimit,
                total: totalFiles,
                totalPages: totalPages,
                hasNext: validPage < totalPages,
                hasPrev: validPage > 1
            }
        });
    } catch (error) {
        next(error);
    }
});

// API: Получить информацию о конкретном файле
app.get('/api/file/:fileId', (req, res, next) => {
    try {
        const fileData = db.getFileById(req.params.fileId);
        if (fileData) {
            res.json(fileData);
        } else {
            const err = new Error('File not found');
            err.status = 404;
            next(err);
        }
    } catch (error) {
        next(error);
    }
});

// API: Получить статистику
app.get('/api/stats', (req, res, next) => {
    try {
        const filesData = loadFilesData();
        const categories = {};
        const tagsCount = {};
        const typesCount = {};
        
        filesData.forEach(file => {
            if (file.category) categories[file.category] = (categories[file.category] || 0) + 1;
            (file.tags || []).forEach(tag => tagsCount[tag] = (tagsCount[tag] || 0) + 1);
            if (file.type) typesCount[file.type] = (typesCount[file.type] || 0) + 1;
        });
        
        res.json({ total_files: filesData.length, categories, tags: tagsCount, types: typesCount });
    } catch (error) {
        next(error);
    }
});

// API: Получить фильтры
app.get('/api/filters', (req, res, next) => {
    try {
        const filesData = loadFilesData();
        const categories = new Set();
        const tags = new Set();
        const types = new Set();
        
        filesData.forEach(file => {
            if (file.category) categories.add(file.category);
            (file.tags || []).forEach(tag => tags.add(tag));
            if (file.type) types.add(file.type);
        });
        
        res.json({
            categories: Array.from(categories).sort(),
            tags: Array.from(tags).sort(),
            types: Array.from(types).sort()
        });
    } catch (error) {
        next(error);
    }
});

// API: Проверить файлы и регенерировать данные
app.post('/api/check-files', async (req, res, next) => {
    try {
        if (!fsSync.existsSync(ORIGINAL_SRC_FILES_DIR)) {
            const err = new Error(`Директория ${ORIGINAL_SRC_FILES_DIR} не найдена`);
            err.status = 404;
            return next(err);
        }
        
        console.log('[api/check-files] Запуск конвертации файлов...');
        const convertedCount = await convertAllFilesToMd(ORIGINAL_SRC_FILES_DIR, RDY_FILES_DIR, false);
        
        console.log('[api/check-files] Запуск генерации данных...');
        // Генерируем данные и сохраняем в SQLite
        const { scanFiles } = require('./generateData');
        const scriptDir = __dirname;
        let srcFilesDir;
        
        if (fsSync.existsSync('/app/src_files')) {
            srcFilesDir = '/app/src_files';
        } else {
            const parentSrc = path.join(scriptDir, '..', 'src_files');
            srcFilesDir = fsSync.existsSync(parentSrc) ? parentSrc : path.join(scriptDir, 'src_files');
        }
        
        const filesData = await scanFiles(srcFilesDir);
        console.log(`[api/check-files] Найдено файлов: ${filesData.length}`);
        
        // Удаляем из базы файлы, которых больше нет в src_files или rdy_files
        const dbDeletedCount = db.deleteFilesByPaths(srcFilesDir, RDY_FILES_DIR, USER_CREATED_FILES_DIR);
        console.log(`[api/check-files] Удалено из базы несуществующих файлов: ${dbDeletedCount}`);
        
        // Сохраняем в SQLite
        db.saveFilesBatch(filesData);
        console.log('[api/check-files] Данные сохранены в SQLite');
        
        res.json({
            success: true,
            message: `Проверка завершена. Удалено из базы: ${dbDeletedCount}. Конвертировано новых файлов: ${convertedCount}. Обработано файлов: ${filesData.length}.`,
            deleted_from_db: dbDeletedCount,
            converted_count: convertedCount,
            files_count: filesData.length
        });
    } catch (error) {
        console.error('[api/check-files] Ошибка:', error);
        next(error);
    }
});

// API: Перепроверить файлы (удалить конвертированные и пересоздать)
app.post('/api/recheck-files', async (req, res, next) => {
    try {
        console.log('[api/recheck-files] Начало перепроверки файлов...');
        
        // Функция для рекурсивного поиска всех файлов в директории
        async function getAllFiles(dir, fileList = []) {
            const entries = await fs.readdir(dir, { withFileTypes: true });
            
            for (const entry of entries) {
                if (entry.name.startsWith('.')) continue;
                
                const fullPath = path.join(dir, entry.name);
                
                if (entry.isDirectory()) {
                    await getAllFiles(fullPath, fileList);
                } else if (entry.isFile()) {
                    fileList.push(fullPath);
                }
            }
            
            return fileList;
        }
        
        // Получаем все файлы из src_files
        const srcFiles = await getAllFiles(ORIGINAL_SRC_FILES_DIR);
        console.log(`[api/recheck-files] Найдено файлов в src_files: ${srcFiles.length}`);
        
        // Создаем множество путей к .md файлам, которые должны существовать в rdy_files
        const expectedMdFiles = new Set();
        const supportedExtensions = new Set([
            '.docx', '.doc', '.xlsx', '.xls', '.pptx', '.ppt',
            '.txt', '.md', '.json', '.html', '.css', '.js', '.py', '.java',
            '.cpp', '.cs', '.rs', '.c', '.h', '.hpp'
        ]);
        
        for (const srcFile of srcFiles) {
            const ext = path.extname(srcFile).toLowerCase();
            // Пропускаем файлы без расширения или с неизвестными расширениями
            if (!ext || !supportedExtensions.has(ext)) {
                continue;
            }
            
            // Вычисляем относительный путь от src_files
            const relPath = path.relative(ORIGINAL_SRC_FILES_DIR, srcFile);
            // Меняем расширение на .md
            const mdRelPath = relPath.replace(/\.[^.]+$/, '.md');
            // Формируем путь в rdy_files
            const mdPath = path.join(RDY_FILES_DIR, mdRelPath);
            expectedMdFiles.add(mdPath);
        }
        
        console.log(`[api/recheck-files] Ожидается ${expectedMdFiles.size} .md файлов в rdy_files`);
        
        // Получаем все файлы из rdy_files (исключая папку user_created)
        const rdyFiles = await getAllFiles(RDY_FILES_DIR);
        console.log(`[api/recheck-files] Найдено файлов в rdy_files: ${rdyFiles.length}`);
        
        // Получаем список файлов, созданных пользователем, из БД
        const filesData = loadFilesData();
        const userCreatedFiles = new Set();
        filesData.forEach(file => {
            if (file.userCreated && file.path) {
                // Преобразуем путь из БД в полный путь к файлу
                let relativePath = file.path;
                // Поддерживаем старый формат rdy_files/user_created/ и новый user_created/
                if (relativePath.startsWith('rdy_files/user_created/')) {
                    relativePath = relativePath.substring(24); // Убираем 'rdy_files/user_created/'
                    const fullPath = path.join(USER_CREATED_FILES_DIR, relativePath);
                    userCreatedFiles.add(fullPath);
                } else if (relativePath.startsWith('user_created/')) {
                    relativePath = relativePath.substring(13); // Убираем 'user_created/'
                    const fullPath = path.join(USER_CREATED_FILES_DIR, relativePath);
                    userCreatedFiles.add(fullPath);
                } else if (relativePath.startsWith('rdy_files/')) {
                    // Старый формат, не user_created
                    relativePath = relativePath.substring(10);
                    const fullPath = path.join(RDY_FILES_DIR, relativePath);
                    userCreatedFiles.add(fullPath);
                }
            }
        });
        console.log(`[api/recheck-files] Найдено файлов, созданных пользователем: ${userCreatedFiles.size}`);
        
        // Удаляем только те файлы, которые соответствуют файлам из src_files
        // И НЕ являются файлами, созданными пользователем
        let deletedCount = 0;
        for (const rdyFile of rdyFiles) {
            // Пропускаем файлы из папки user_created (старое расположение внутри rdy_files)
            if (rdyFile.includes(path.join(RDY_FILES_DIR, 'user_created'))) {
                continue;
            }
            
            // Пропускаем файлы, созданные пользователем (по флагу в БД)
            if (userCreatedFiles.has(rdyFile)) {
                console.log(`[api/recheck-files] Пропущен файл, созданный пользователем: ${path.relative(RDY_FILES_DIR, rdyFile)}`);
                continue;
            }
            
            // Проверяем, является ли это .md файлом, который соответствует файлу из src_files
            if (expectedMdFiles.has(rdyFile)) {
                try {
                    await fs.unlink(rdyFile);
                    deletedCount++;
                    console.log(`[api/recheck-files] Удален: ${path.relative(RDY_FILES_DIR, rdyFile)}`);
                } catch (error) {
                    console.warn(`[api/recheck-files] Не удалось удалить ${rdyFile}: ${error.message}`);
                }
            }
        }
        
        console.log(`[api/recheck-files] Удалено файлов: ${deletedCount}`);
        
        // Теперь запускаем конвертацию заново
        console.log('[api/recheck-files] Запуск конвертации файлов...');
        const convertedCount = await convertAllFilesToMd(ORIGINAL_SRC_FILES_DIR, RDY_FILES_DIR, false);
        
        // Запускаем генерацию данных
        console.log('[api/recheck-files] Запуск генерации данных...');
        const { scanFiles } = require('./generateData');
        const scriptDir = __dirname;
        let srcFilesDir;
        
        if (fsSync.existsSync('/app/src_files')) {
            srcFilesDir = '/app/src_files';
        } else {
            const parentSrc = path.join(scriptDir, '..', 'src_files');
            srcFilesDir = fsSync.existsSync(parentSrc) ? parentSrc : path.join(scriptDir, 'src_files');
        }
        
        // Сканируем файлы из src_files
        const scannedFilesData = await scanFiles(srcFilesDir);
        console.log(`[api/recheck-files] Найдено файлов: ${scannedFilesData.length}`);
        
        // Удаляем из базы файлы, которых больше нет в src_files или rdy_files
        // Делаем это после сканирования, чтобы знать какие файлы существуют
        const dbDeletedCount = db.deleteFilesByPaths(srcFilesDir, RDY_FILES_DIR, USER_CREATED_FILES_DIR);
        console.log(`[api/recheck-files] Удалено из базы несуществующих файлов: ${dbDeletedCount}`);
        
        // Сохраняем в SQLite (INSERT OR REPLACE обновит существующие записи)
        db.saveFilesBatch(scannedFilesData);
        console.log('[api/recheck-files] Данные сохранены в SQLite');
        
        res.json({
            success: true,
            message: `Перепроверка завершена. Удалено MD файлов: ${deletedCount}. Удалено из базы: ${dbDeletedCount}. Конвертировано новых файлов: ${convertedCount}. Обработано файлов: ${scannedFilesData.length}.`,
            deleted_md_count: deletedCount,
            deleted_from_db: dbDeletedCount,
            converted_count: convertedCount,
            processed_count: scannedFilesData.length,
            files_count: scannedFilesData.length
        });
    } catch (error) {
        console.error('[api/recheck-files] Ошибка:', error);
        next(error);
    }
});

// API: Редактировать категорию
app.post('/api/category/edit', async (req, res, next) => {
    try {
        const { oldName, newName, mergeTo } = req.body;
        
        if (!oldName && !newName) {
            return res.status(400).json({ success: false, error: 'Не указано название категории' });
        }
        
        const filesData = loadFilesData();
        let updatedCount = 0;
        
        if (mergeTo) {
            // Объединяем категории
            filesData.forEach(file => {
                if (file.category === oldName) {
                    db.updateFile(file.id, { category: mergeTo });
                    updatedCount++;
                }
            });
            res.json({
                success: true,
                message: `Категория "${oldName}" объединена с "${mergeTo}". Обновлено файлов: ${updatedCount}`
            });
        } else if (oldName && newName && oldName !== newName) {
            // Переименовываем категорию
            filesData.forEach(file => {
                if (file.category === oldName) {
                    db.updateFile(file.id, { category: newName });
                    updatedCount++;
                }
            });
            res.json({
                success: true,
                message: `Категория "${oldName}" переименована в "${newName}". Обновлено файлов: ${updatedCount}`
            });
        } else if (!oldName && newName) {
            // Создаем новую категорию (просто возвращаем успех, категория создастся при использовании)
            res.json({
                success: true,
                message: `Категория "${newName}" готова к использованию. Она будет создана при добавлении файла с этой категорией.`
            });
        } else {
            res.status(400).json({ success: false, error: 'Неверные параметры' });
        }
    } catch (error) {
        console.error('[api/category/edit] Ошибка:', error);
        next(error);
    }
});

// API: Удалить категорию
app.post('/api/category/delete', async (req, res, next) => {
    try {
        const { name } = req.body;
        
        if (!name) {
            return res.status(400).json({ success: false, error: 'Не указано название категории' });
        }
        
        const filesData = loadFilesData();
        let updatedCount = 0;
        
        // Удаляем категорию (устанавливаем null)
        filesData.forEach(file => {
            if (file.category === name) {
                db.updateFile(file.id, { category: null });
                updatedCount++;
            }
        });
        
        res.json({
            success: true,
            message: `Категория "${name}" удалена. Обновлено файлов: ${updatedCount}`
        });
    } catch (error) {
        console.error('[api/category/delete] Ошибка:', error);
        next(error);
    }
});

// API: Редактировать тег
app.post('/api/tag/edit', async (req, res, next) => {
    try {
        const { oldName, newName, mergeTo } = req.body;
        
        if (!oldName && !newName) {
            return res.status(400).json({ success: false, error: 'Не указано название тега' });
        }
        
        const filesData = loadFilesData();
        let updatedCount = 0;
        
        if (mergeTo) {
            // Объединяем теги
            filesData.forEach(file => {
                if (file.tags && Array.isArray(file.tags) && file.tags.includes(oldName)) {
                    const newTags = file.tags.filter(t => t !== oldName);
                    if (!newTags.includes(mergeTo)) {
                        newTags.push(mergeTo);
                    }
                    db.updateFile(file.id, { tags: newTags });
                    updatedCount++;
                }
            });
            res.json({
                success: true,
                message: `Тег "${oldName}" объединен с "${mergeTo}". Обновлено файлов: ${updatedCount}`
            });
        } else if (oldName && newName && oldName !== newName) {
            // Переименовываем тег
            filesData.forEach(file => {
                if (file.tags && Array.isArray(file.tags) && file.tags.includes(oldName)) {
                    const newTags = file.tags.map(t => t === oldName ? newName : t);
                    db.updateFile(file.id, { tags: newTags });
                    updatedCount++;
                }
            });
            res.json({
                success: true,
                message: `Тег "${oldName}" переименован в "${newName}". Обновлено файлов: ${updatedCount}`
            });
        } else if (!oldName && newName) {
            // Создаем новый тег (просто возвращаем успех, тег создастся при использовании)
            res.json({
                success: true,
                message: `Тег "${newName}" готов к использованию. Он будет создан при добавлении файла с этим тегом.`
            });
        } else {
            res.status(400).json({ success: false, error: 'Неверные параметры' });
        }
    } catch (error) {
        console.error('[api/tag/edit] Ошибка:', error);
        next(error);
    }
});

// API: Удалить тег
app.post('/api/tag/delete', async (req, res, next) => {
    try {
        const { name } = req.body;
        
        if (!name) {
            return res.status(400).json({ success: false, error: 'Не указано название тега' });
        }
        
        const filesData = loadFilesData();
        let updatedCount = 0;
        
        // Удаляем тег из всех файлов
        filesData.forEach(file => {
            if (file.tags && Array.isArray(file.tags) && file.tags.includes(name)) {
                const newTags = file.tags.filter(t => t !== name);
                db.updateFile(file.id, { tags: newTags });
                updatedCount++;
            }
        });
        
        res.json({
            success: true,
            message: `Тег "${name}" удален. Обновлено файлов: ${updatedCount}`
        });
    } catch (error) {
        console.error('[api/tag/delete] Ошибка:', error);
        next(error);
    }
});

// API: Статус сервера
app.get('/api/status', (req, res) => {
    try {
        const uptime = process.uptime();
        const uptimeHours = Math.floor(uptime / 3600);
        const uptimeMinutes = Math.floor((uptime % 3600) / 60);
        const uptimeSeconds = Math.floor(uptime % 60);
        
        const uptimeString = uptimeHours > 0 
            ? `${uptimeHours}ч ${uptimeMinutes}м`
            : uptimeMinutes > 0
            ? `${uptimeMinutes}м ${uptimeSeconds}с`
            : `${uptimeSeconds}с`;
        
        res.json({
            status: 'online',
            uptime: uptime,
            uptimeString: uptimeString,
            memory: process.memoryUsage(),
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('[api/status] Ошибка:', error);
        res.status(500).json({
            status: 'error',
            error: error.message
        });
    }
});

// API: Скачать файл
app.get('/download/*splat', async (req, res, next) => {
    try {
        let filepath = req.params.splat || req.path.replace('/download/', '');
        filepath = decodeFilePath(filepath);
        const fileId = req.query.file_id;
        
        console.log(`[download] Request: ${req.path}`);
        console.log(`[download] Decoded path: ${filepath}`);
        console.log(`[download] File ID: ${fileId}`);
        
        const filesData = loadFilesData();
        const { fileInfo, filepath: normalizedPath } = findFileInfo(filesData, filepath, fileId);
        
        console.log(`[download] Normalized path: ${normalizedPath}`);
        console.log(`[download] File info:`, fileInfo ? { name: fileInfo.name, path: fileInfo.path, userCreated: fileInfo.userCreated } : 'null');
        
        let filePath;
        let baseDir;
        
        // Определяем, откуда скачивать файл
        // Используем fileInfo.path напрямую, так как там хранится полный путь
        const filePathFromDb = fileInfo ? fileInfo.path : normalizedPath;
        
        if (filePathFromDb && filePathFromDb.startsWith('user_created/')) {
            // Файл из user_created (новое расположение)
            const relativePath = filePathFromDb.substring(13); // Убираем 'user_created/'
            filePath = path.resolve(USER_CREATED_FILES_DIR, relativePath);
            baseDir = USER_CREATED_FILES_DIR;
            console.log(`[download] File from user_created: ${filePath}`);
        } else if (filePathFromDb && filePathFromDb.startsWith('rdy_files/user_created/')) {
            // Старый формат пути - миграция
            const relativePath = filePathFromDb.substring(24); // Убираем 'rdy_files/user_created/'
            filePath = path.resolve(USER_CREATED_FILES_DIR, relativePath);
            baseDir = USER_CREATED_FILES_DIR;
            console.log(`[download] File from user_created (old format): ${filePath}`);
        } else if (filePathFromDb && filePathFromDb.startsWith('rdy_files/')) {
            // Файл из rdy_files
            const relativePath = filePathFromDb.substring(10); // Убираем 'rdy_files/'
            filePath = path.resolve(RDY_FILES_DIR, relativePath);
            baseDir = RDY_FILES_DIR;
            console.log(`[download] File from rdy_files: ${filePath}`);
        } else if (fileInfo && fileInfo.userCreated) {
            // Файл создан пользователем - в user_created/
            const fileName = fileInfo.name || path.basename(normalizedPath);
            filePath = path.resolve(USER_CREATED_FILES_DIR, fileName);
            baseDir = USER_CREATED_FILES_DIR;
            console.log(`[download] User-created file: ${filePath}`);
        } else {
            // Файл из src_files (оригинальный)
            // Убираем префикс src_files/ если он есть
            let relativePath = normalizedPath;
            if (relativePath.startsWith('src_files/')) {
                relativePath = relativePath.substring(10); // Убираем 'src_files/'
            }
            filePath = path.resolve(ORIGINAL_SRC_FILES_DIR, relativePath);
            baseDir = ORIGINAL_SRC_FILES_DIR;
            console.log(`[download] File from src_files: ${filePath}`);
        }
        
        const baseDirResolved = path.resolve(baseDir);
        
        console.log(`[download] Base dir: ${baseDirResolved}`);
        console.log(`[download] Full file path: ${filePath}`);
        
        // Проверка безопасности пути
        if (!filePath.startsWith(baseDirResolved)) {
            console.error(`[download] Access denied: ${filePath} not in ${baseDirResolved}`);
            const err = new Error('Access denied');
            err.status = 403;
            return next(err);
        }
        
        if (!fsSync.existsSync(filePath)) {
            console.error(`[download] File not found: ${filePath}`);
            const err = new Error(`File not found: ${filePath}`);
            err.status = 404;
            return next(err);
        }
        
        const stats = fsSync.statSync(filePath);
        if (!stats.isFile()) {
            console.error(`[download] Path is not a file: ${filePath}`);
            const err = new Error('Path is not a file');
            err.status = 404;
            return next(err);
        }
        
        // Используем оригинальное имя файла
        const downloadFileName = fileInfo ? fileInfo.name : path.basename(filePath);
        const fileExtension = path.extname(downloadFileName).toLowerCase();
        
        // Для PDF файлов открываем в браузере (inline), для остальных - скачиваем (attachment)
        if (fileExtension === '.pdf') {
            console.log(`[download] Opening PDF in browser: ${filePath}`);
            // Используем потоковую отправку с правильными заголовками для просмотра в браузере
            const fileStream = fsSync.createReadStream(filePath);
            res.setHeader('Content-Type', 'application/pdf');
            // Для inline просмотра можно не указывать filename или указать только inline
            res.setHeader('Content-Disposition', 'inline');
            res.setHeader('Content-Length', stats.size);
            // Отключаем кэширование для PDF, чтобы всегда показывать актуальную версию
            res.setHeader('Cache-Control', 'no-cache');
            fileStream.pipe(res);
            fileStream.on('error', (err) => {
                console.error(`[download] Error streaming PDF file: ${err.message}`);
                if (!res.headersSent) {
                    next(err);
                }
            });
            return;
        }
        
        console.log(`[download] Downloading: ${filePath} as ${downloadFileName}`);
        
        // Устанавливаем правильные заголовки для скачивания
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(downloadFileName)}"`);
        res.setHeader('Content-Type', 'application/octet-stream');
        
        res.download(filePath, downloadFileName, (err) => {
            if (err) {
                console.error(`[download] Error downloading file: ${err.message}`);
                next(err);
            } else {
                console.log(`[download] File downloaded successfully: ${downloadFileName}`);
            }
        });
    } catch (error) {
        console.error(`[download] Exception: ${error.message}`);
        console.error(`[download] Stack: ${error.stack}`);
        next(error);
    }
});

// Валидация входных данных
function validateString(value, fieldName, maxLength = 1000) {
    if (value !== undefined && value !== null) {
        if (typeof value !== 'string') {
            throw new Error(`${fieldName} должен быть строкой`);
        }
        if (value.length > maxLength) {
            throw new Error(`${fieldName} не должен превышать ${maxLength} символов`);
        }
        return value.trim();
    }
    return undefined;
}

function validateArray(value, fieldName, maxItems = 100) {
    if (value !== undefined && value !== null) {
        if (Array.isArray(value)) {
            if (value.length > maxItems) {
                throw new Error(`${fieldName} не должен содержать более ${maxItems} элементов`);
            }
            return value.filter(item => item && typeof item === 'string' && item.trim().length > 0).map(item => item.trim());
        } else if (typeof value === 'string') {
            return value.split(',').map(t => t.trim()).filter(t => t).slice(0, maxItems);
        }
    }
    return undefined;
}

// API: Загрузить файл
app.post('/api/upload', upload.single('file'), async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'Файл не был загружен' });
        }

        const uploadedFile = req.file;
        const metadata = req.body;
        
        // Правильно декодируем имя файла с кириллицей
        let fileName = uploadedFile.originalname;
        try {
            // Пытаемся декодировать как UTF-8, если это не сработает, используем исходное имя
            if (Buffer.isEncoding('utf8')) {
                fileName = Buffer.from(uploadedFile.originalname, 'latin1').toString('utf8');
            }
        } catch (e) {
            // Если декодирование не удалось, используем исходное имя
            fileName = uploadedFile.originalname;
        }
        
        console.log(`[api/upload] Загружен файл: ${fileName} (original: ${uploadedFile.originalname})`);
        
        // Валидация метаданных
        const category = validateString(metadata.category, 'Категория', 200);
        const description = validateString(metadata.description, 'Описание', 5000);
        const title = validateString(metadata.title, 'Заголовок', 500);
        const tags = validateArray(metadata.tags, 'Теги', 50);
        
        // Определяем путь назначения (относительный путь внутри user_created)
        let destinationPath = metadata.path || fileName;
        // Убираем префикс user_created/, если он есть, так как будем использовать USER_CREATED_FILES_DIR
        if (destinationPath.startsWith('user_created/')) {
            destinationPath = destinationPath.substring(13);
        }
        
        const finalPath = path.join(USER_CREATED_FILES_DIR, destinationPath);
        const finalDir = path.dirname(finalPath);
        
        // Создаем директорию, если её нет
        await fs.mkdir(finalDir, { recursive: true });
        
        // Перемещаем файл из временной директории в финальную
        await fs.rename(uploadedFile.path, finalPath);
        
        // Определяем тип файла
        const ext = path.extname(fileName).toLowerCase();
        const fileType = ext.substring(1) || 'файл';
        
        // Генерируем уникальный ID
        const newId = crypto.randomBytes(16).toString('hex');
        
        // Получаем размер файла
        const stats = await fs.stat(finalPath);
        const fileSize = stats.size;
        const sizeString = fileSize < 1024 ? `${fileSize} B` : 
                          fileSize < 1024 * 1024 ? `${(fileSize / 1024).toFixed(2)} KB` : 
                          `${(fileSize / (1024 * 1024)).toFixed(2)} MB`;
        
        // Создаем запись в базе данных (путь храним как user_created/...)
        const newEntry = {
            id: newId,
            name: fileName,
            path: `user_created/${destinationPath}`,
            title: title || uploadedFile.originalname,
            category: category,
            tags: tags,
            description: description,
            type: fileType,
            hasContent: false, // Будет обновлено при следующей проверке файлов
            userCreated: true,
            size: sizeString,
            modified: new Date().toISOString()
        };
        
        // Удаляем undefined значения
        Object.keys(newEntry).forEach(key => {
            if (newEntry[key] === undefined) {
                delete newEntry[key];
            }
        });
        
        // Сохраняем в SQLite
        db.saveFile(newEntry);
        
        console.log(`[api/upload] Файл успешно загружен: ${finalPath}`);
        
        res.json({
            success: true,
            entry: newEntry,
            message: 'Файл успешно загружен',
            id: newId
        });
    } catch (error) {
        // Удаляем временный файл при ошибке
        if (req.file && req.file.path) {
            try {
                await fs.unlink(req.file.path);
            } catch (unlinkError) {
                console.error(`[api/upload] Ошибка при удалении временного файла: ${unlinkError.message}`);
            }
        }
        console.error(`[api/upload] Ошибка:`, error.message);
        next(error);
    }
});

// API: Создать новую запись
app.post('/api/create', async (req, res, next) => {
    try {
        const data = req.body;
        
        console.log(`[api/create] Запрос на создание новой записи`);
        
        // Валидация входных данных
        if (!data.name || typeof data.name !== 'string' || data.name.trim().length === 0) {
            const err = new Error('Имя файла обязательно и должно быть непустой строкой');
            err.status = 400;
            return next(err);
        }
        
        if (data.name.length > 500) {
            const err = new Error('Имя файла не должно превышать 500 символов');
            err.status = 400;
            return next(err);
        }
        
        // Валидация остальных полей
        const name = validateString(data.name, 'Имя файла', 500);
        const title = validateString(data.title, 'Заголовок', 500);
        const description = validateString(data.description, 'Описание', 5000);
        const category = validateString(data.category, 'Категория', 200);
        const tags = validateArray(data.tags, 'Теги', 50);
        const content = validateString(data.content, 'Содержимое', 1000000); // 1MB максимум для текста
        const filePath = validateString(data.path, 'Путь', 1000);
        
        if (!data.extension || typeof data.extension !== 'string' || data.extension.trim().length === 0) {
            const err = new Error('Расширение файла обязательно');
            err.status = 400;
            return next(err);
        }
        
        const cleanExtension = extension.trim().toLowerCase().replace(/^\./, ''); // Убираем точку если есть
        
        // Формируем полное имя файла
        const fullFileName = `${name}.${cleanExtension}`;
        
        // Генерируем уникальный ID
        const newId = crypto.randomBytes(16).toString('hex');
        
        // Определяем тип файла из расширения
        const fileType = cleanExtension || 'файл';
        
        // Нормализуем путь - должен быть в формате user_created/...
        let normalizedPath = filePath || `user_created/${fullFileName}`;
        if (!normalizedPath.startsWith('user_created/')) {
            // Убираем префикс rdy_files/user_created/ или rdy_files/, если есть
            if (normalizedPath.startsWith('rdy_files/user_created/')) {
                normalizedPath = normalizedPath.substring(24); // Убираем 'rdy_files/user_created/'
                normalizedPath = `user_created/${normalizedPath}`;
            } else if (normalizedPath.startsWith('rdy_files/')) {
                const relativePath = normalizedPath.substring(10); // Убираем 'rdy_files/'
                normalizedPath = `user_created/${relativePath}`;
            } else {
                normalizedPath = `user_created/${normalizedPath}`;
            }
        }
        
        // Создаем новую запись с валидированными данными
        const newEntry = {
            id: newId,
            name: fullFileName,
            path: normalizedPath,
            title: title || name,
            category: category,
            tags: tags,
            description: description,
            content: content,
            type: fileType,
            hasContent: !!content,
            userCreated: true, // Флаг, что файл создан пользователем
            modified: new Date().toISOString()
        };
        
        // Удаляем undefined значения
        Object.keys(newEntry).forEach(key => {
            if (newEntry[key] === undefined) {
                delete newEntry[key];
            }
        });
        
        // Создаем файл сразу в user_created
        if (newEntry.content) {
            try {
                // Получаем относительный путь от user_created
                let relativePath = normalizedPath;
                if (relativePath.startsWith('user_created/')) {
                    relativePath = relativePath.substring(13); // Убираем 'user_created/'
                } else if (relativePath.startsWith('rdy_files/user_created/')) {
                    relativePath = relativePath.substring(24); // Убираем 'rdy_files/user_created/'
                } else if (relativePath.startsWith('rdy_files/')) {
                    relativePath = relativePath.substring(10); // Убираем 'rdy_files/'
                }
                
                // Формируем полный путь к файлу в user_created
                const filePath = path.join(USER_CREATED_FILES_DIR, relativePath);
                
                // Создаем директорию, если её нет
                const fileDir = path.dirname(filePath);
                await fs.mkdir(fileDir, { recursive: true });
                
                // Сохраняем файл в user_created
                await fs.writeFile(filePath, newEntry.content, 'utf-8');
                console.log(`[api/create] Создан файл в user_created: ${filePath}`);
            } catch (fileError) {
                console.error(`[api/create] Ошибка при создании файла:`, fileError.message);
                console.error(`[api/create] Stack:`, fileError.stack);
                // Продолжаем создание записи даже если файл не создан
            }
        }
        
        // Сохраняем в SQLite
        db.saveFile(newEntry);
        
        console.log(`[api/create] Запись успешно создана с ID: ${newId}`);
        res.json({ 
            success: true, 
            entry: newEntry, 
            message: 'Запись успешно создана',
            id: newId
        });
    } catch (error) {
        console.error(`[api/create] Ошибка:`, error.message);
        console.error(`[api/create] Stack:`, error.stack);
        next(error);
    }
});

// API: Обновить запись
app.put('/api/update/:fileId', async (req, res, next) => {
    try {
        const fileId = req.params.fileId;
        const data = req.body;
        
        console.log(`[api/update] Запрос на обновление записи с ID: ${fileId}`);
        console.log(`[api/update] Данные для обновления:`, Object.keys(data));
        
        if (!fileId || fileId === 'undefined' || fileId === 'null' || fileId.trim() === '') {
            const err = new Error('ID файла не указан');
            err.status = 400;
            return next(err);
        }
        
        const filesData = loadFilesData();
        console.log(`[api/update] Всего записей в базе: ${filesData.length}`);
        console.log(`[api/update] Ищем запись с ID: "${fileId}"`);
        
        // Логируем первые несколько ID для отладки
        if (filesData.length > 0) {
            console.log(`[api/update] Примеры ID в базе:`, filesData.slice(0, 5).map(f => f.id));
        }
        
        const entryIndex = filesData.findIndex(f => f.id === fileId);
        
        if (entryIndex === -1) {
            console.error(`[api/update] Запись с ID "${fileId}" не найдена в базе данных`);
            console.error(`[api/update] Доступные ID:`, filesData.map(f => f.id || '(нет ID)').slice(0, 10));
            const err = new Error(`Запись с ID "${fileId}" не найдена`);
            err.status = 404;
            return next(err);
        }
        
        console.log(`[api/update] Запись найдена на индексе ${entryIndex}`);
        const entry = filesData[entryIndex];
        
        // Подготавливаем данные для обновления
        const updates = {};
        Object.keys(data).forEach(key => {
            if (key !== 'id') {
                updates[key] = data[key];
                entry[key] = data[key]; // Обновляем локальную копию для использования ниже
            }
        });
        
        // Сохраняем флаг userCreated, если файл был создан пользователем
        if (entry.userCreated) {
            updates.userCreated = true;
        }
        
        // Если обновляется содержимое (content), сохраняем его в файл
        if (data.content !== undefined && entry.path) {
            try {
                let filePath;
                let baseDir;
                
                // Определяем путь к файлу
                if (entry.path.startsWith('user_created/')) {
                    // Файл из user_created
                    const relativePath = entry.path.substring(13); // Убираем 'user_created/'
                    filePath = path.resolve(USER_CREATED_FILES_DIR, relativePath);
                    baseDir = USER_CREATED_FILES_DIR;
                    console.log(`[api/update] Сохранение содержимого в user_created: ${filePath}`);
                } else if (entry.path.startsWith('rdy_files/user_created/')) {
                    // Старый формат пути - миграция
                    const relativePath = entry.path.substring(24); // Убираем 'rdy_files/user_created/'
                    filePath = path.resolve(USER_CREATED_FILES_DIR, relativePath);
                    baseDir = USER_CREATED_FILES_DIR;
                    // Обновляем путь в записи на новый формат
                    entry.path = `user_created/${relativePath}`;
                    updates.path = entry.path;
                    console.log(`[api/update] Сохранение содержимого в user_created (old format): ${filePath}`);
                } else if (entry.path.startsWith('rdy_files/')) {
                    // Файл из rdy_files
                    const relativePath = entry.path.substring(10); // Убираем 'rdy_files/'
                    filePath = path.resolve(RDY_FILES_DIR, relativePath);
                    baseDir = RDY_FILES_DIR;
                    console.log(`[api/update] Сохранение содержимого в rdy_files: ${filePath}`);
                } else if (entry.path.startsWith('src_files/')) {
                    // Для файлов из src_files создаем markdown версию в rdy_files
                    const relativePath = entry.path.substring(10);
                    const mdFileName = path.basename(relativePath, path.extname(relativePath)) + '.md';
                    const relativeDir = path.dirname(relativePath);
                    filePath = relativeDir === '.' || relativeDir === ''
                        ? path.join(RDY_FILES_DIR, mdFileName)
                        : path.join(RDY_FILES_DIR, relativeDir, mdFileName);
                    baseDir = RDY_FILES_DIR;
                    console.log(`[api/update] Создание markdown версии в rdy_files: ${filePath}`);
                } else if (entry.userCreated) {
                    // Файл создан пользователем, но путь не указан - создаем в user_created
                    const fileName = entry.name || 'untitled.md';
                    filePath = path.join(USER_CREATED_FILES_DIR, fileName);
                    baseDir = USER_CREATED_FILES_DIR;
                    // Обновляем путь в записи
                    entry.path = `user_created/${fileName}`;
                    updates.path = entry.path;
                    console.log(`[api/update] Создание файла пользователя в user_created: ${filePath}`);
                } else {
                    // Если путь не указан явно, создаем в корне rdy_files
                    const fileName = entry.name || 'untitled.md';
                    filePath = path.join(RDY_FILES_DIR, fileName);
                    baseDir = RDY_FILES_DIR;
                    console.log(`[api/update] Создание файла в корне rdy_files: ${filePath}`);
                }
                
                // Создаем директорию, если её нет
                const fileDir = path.dirname(filePath);
                await fs.mkdir(fileDir, { recursive: true });
                
                // Сохраняем содержимое в файл
                await fs.writeFile(filePath, data.content, 'utf-8');
                console.log(`[api/update] Содержимое успешно сохранено в файл: ${filePath}`);
                
                // Обновляем путь в записи, если он изменился (для файлов не из user_created)
                if (!entry.path.startsWith('user_created/') && !entry.path.startsWith('rdy_files/user_created/') && baseDir === RDY_FILES_DIR) {
                    const relativePath = path.relative(RDY_FILES_DIR, filePath);
                    entry.path = `rdy_files/${relativePath.replace(/\\/g, '/')}`;
                    updates.path = entry.path;
                    console.log(`[api/update] Обновлен путь в записи: ${entry.path}`);
                }
            } catch (fileError) {
                console.error(`[api/update] Ошибка при сохранении файла:`, fileError.message);
                // Продолжаем обновление записи даже если файл не сохранился
            }
        }
        
        // Сохраняем обновленные данные в SQLite
        db.updateFile(fileId, updates);
        
        // Загружаем обновленную запись
        const updatedEntry = db.getFileById(fileId);
        
        console.log(`[api/update] Запись успешно обновлена`);
        res.json({ success: true, entry: updatedEntry, message: 'Запись успешно обновлена' });
    } catch (error) {
        console.error(`[api/update] Ошибка:`, error.message);
        console.error(`[api/update] Stack:`, error.stack);
        next(error);
    }
});

// API: Удалить запись
app.delete('/api/delete/:fileId', async (req, res, next) => {
    try {
        // Проверяем, существует ли файл
        const file = db.getFileById(req.params.fileId);
        if (!file) {
            const err = new Error('Запись не найдена');
            err.status = 404;
            return next(err);
        }
        
        // Удаляем из SQLite
        db.deleteFile(req.params.fileId);
        res.json({ success: true, message: 'Запись успешно удалена' });
    } catch (error) {
        next(error);
    }
});

// Роут для просмотра Excel файлов через SheetJS
app.get('/view-xlsx/*splat', async (req, res, next) => {
    try {
        let filepath = req.params.splat || req.path.replace('/view-xlsx/', '');
        filepath = decodeFilePath(filepath);
        const fileId = req.query.file_id;
        
        const filesData = loadFilesData();
        const { fileInfo, filepath: normalizedPath } = findFileInfo(filesData, filepath, fileId);
        
        // Для Excel используем оригинальные файлы из src_files
        const filePath = path.resolve(ORIGINAL_SRC_FILES_DIR, normalizedPath);
        const srcFilesResolved = path.resolve(ORIGINAL_SRC_FILES_DIR);
        
        if (!filePath.startsWith(srcFilesResolved)) {
            return res.status(403).json({ error: 'Access denied' });
        }
        
        if (!fsSync.existsSync(filePath) || !fsSync.statSync(filePath).isFile()) {
            return res.status(404).json({ error: 'File not found' });
        }
        
        // HTML страница для SheetJS
        const fileName = path.basename(filePath);
        // Экранируем имя файла для безопасной вставки в HTML/JavaScript (убираем кавычки из JSON.stringify)
        const fileNameEscaped = JSON.stringify(fileName).slice(1, -1);
        const downloadUrl = `/download/${encodeURIComponent(normalizedPath)}${fileId ? `?file_id=${fileId}` : ''}`;
        // Экранируем downloadUrl для безопасной вставки в template literal
        const downloadUrlEscaped = JSON.stringify(downloadUrl).slice(1, -1);
        const downloadFileNameEscaped = JSON.stringify(fileName).slice(1, -1);
        const fileUrl = `/files/${encodeURIComponent(normalizedPath)}`;
        // Экранируем fileUrl для безопасной вставки в template literal
        const fileUrlEscaped = JSON.stringify(fileUrl).slice(1, -1);
        
        const htmlPage = `<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${fileNameEscaped} - Просмотр</title>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css">
    <style>
        body { font-family: sans-serif; margin: 0; padding: 20px; background-color: #f5f5f5; }
        .header-actions { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; gap: 10px; }
        .action-btn { padding: 10px 20px; border: none; border-radius: 5px; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 8px; color: white; }
        .download-btn { background-color: #27ae60; }
        .back-link { color: #007bff; text-decoration: none; padding: 8px 16px; background-color: #e3f2fd; border-radius: 4px; }
        #excel-container { background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); overflow: auto; }
        table { 
            border-collapse: collapse; 
            width: 100%; 
            position: relative;
            margin: 20px 0;
        }
        th, td { 
            border: 1px solid #ddd; 
            padding: 8px; 
            text-align: left; 
        }
        th { background-color: #007bff; color: white; }
        /* Обертка для таблицы с адресами как в Excel */
        .table-wrapper {
            position: relative;
            overflow: auto;
            margin: 20px 0;
        }
        /* Строка с именами столбцов (как в Excel) */
        .column-header-row {
            display: flex;
            background-color: #f0f0f0;
            border: 1px solid #ddd;
            border-bottom: 2px solid #007bff;
        }
        .row-header-cell {
            min-width: 40px;
            width: 40px;
            background-color: #f0f0f0;
            border-right: 2px solid #007bff;
            border-bottom: 1px solid #ddd;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: bold;
            color: #333;
            font-size: 12px;
            flex-shrink: 0;
            user-select: none;
            -webkit-user-select: none;
            -moz-user-select: none;
            -ms-user-select: none;
        }
        .column-header-cell {
            flex: 1;
            min-width: 80px;
            padding: 8px;
            text-align: center;
            font-weight: bold;
            color: #333;
            font-size: 12px;
            border-right: 1px solid #ddd;
            user-select: none;
            -webkit-user-select: none;
            -moz-user-select: none;
            -ms-user-select: none;
        }
        .table-with-addresses {
            display: flex;
            flex-direction: column;
        }
        .table-row-with-address {
            display: flex;
        }
        .table-cell {
            flex: 1;
            min-width: 80px;
            border: 1px solid #ddd;
            padding: 8px;
            text-align: left;
            word-wrap: break-word;
            position: relative;
            background-color: white;
            user-select: text;
            -webkit-user-select: text;
            -moz-user-select: text;
            -ms-user-select: text;
        }
        .table-cell.selected {
            background-color: #b3d9ff !important;
            border: 2px solid #007bff;
        }
        .table-cell.range-selected {
            background-color: #d4e8ff !important;
        }
        .table-cell.range-start {
            border-top: 2px solid #007bff;
            border-left: 2px solid #007bff;
        }
        .table-cell.range-end {
            border-bottom: 2px solid #007bff;
            border-right: 2px solid #007bff;
        }
        .table-row-header {
            min-width: 40px;
            width: 40px;
            background-color: #f0f0f0;
            border-right: 2px solid #007bff;
            border-bottom: 1px solid #ddd;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: bold;
            color: #333;
            font-size: 12px;
            flex-shrink: 0;
        }
        .table-header-cell {
            background-color: #007bff;
            color: white;
            font-weight: bold;
        }
    </style>
</head>
<body>
    <div class="header-actions">
        <a href="javascript:history.back()" class="back-link"><i class="fas fa-arrow-left"></i> Назад</a>
        <div>
            <a href="#" class="action-btn download-btn" onclick="downloadFile('${downloadUrlEscaped}', '${downloadFileNameEscaped}'); return false;"><i class="fas fa-download"></i> Скачать</a>
        </div>
    </div>
    <div id="excel-container"></div>
    <script>
        // Функция для принудительного скачивания файла
        async function downloadFile(url, filename) {
            try {
                const response = await fetch(url);
                if (!response.ok) {
                    throw new Error('Ошибка при загрузке файла: ' + response.statusText);
                }
                const blob = await response.blob();
                const blobUrl = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = blobUrl;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(blobUrl);
            } catch (error) {
                alert('Ошибка при скачивании файла: ' + error.message);
                console.error('Download error:', error);
            }
        }
        
        // Функция для преобразования номера столбца в буквенное обозначение (A, B, C, ..., Z, AA, AB, ...)
        function getColumnName(colIndex) {
            let result = '';
            colIndex++; // Начинаем с 1 вместо 0
            while (colIndex > 0) {
                colIndex--;
                result = String.fromCharCode(65 + (colIndex % 26)) + result;
                colIndex = Math.floor(colIndex / 26);
            }
            return result;
        }
        
        // Функция для добавления адресов к таблицам (как в Excel)
        function addTableAddresses() {
            const tables = document.querySelectorAll('table');
            tables.forEach((table, tableIndex) => {
                // Пропускаем таблицы, которые уже обработаны
                if (table.dataset.addressesAdded === 'true') {
                    return;
                }
                
                // Обертываем таблицу в контейнер
                const wrapper = document.createElement('div');
                wrapper.className = 'table-wrapper';
                table.parentNode.insertBefore(wrapper, table);
                
                // Создаем новую структуру таблицы с адресами
                const newTable = document.createElement('div');
                newTable.className = 'table-with-addresses';
                
                // Получаем все строки и ячейки
                const rows = table.querySelectorAll('tr');
                const maxCols = Math.max(...Array.from(rows).map(row => row.querySelectorAll('th, td').length));
                
                // Создаем строку с именами столбцов (A, B, C, ...)
                const headerRow = document.createElement('div');
                headerRow.className = 'column-header-row';
                
                // Пустая ячейка в углу
                const cornerCell = document.createElement('div');
                cornerCell.className = 'row-header-cell';
                headerRow.appendChild(cornerCell);
                
                // Ячейки с именами столбцов
                for (let i = 0; i < maxCols; i++) {
                    const colHeader = document.createElement('div');
                    colHeader.className = 'column-header-cell';
                    colHeader.textContent = getColumnName(i);
                    headerRow.appendChild(colHeader);
                }
                newTable.appendChild(headerRow);
                
                // Обрабатываем каждую строку таблицы
                rows.forEach((row, rowIndex) => {
                    const newRow = document.createElement('div');
                    newRow.className = 'table-row-with-address';
                    
                    // Добавляем номер строки слева
                    const rowHeader = document.createElement('div');
                    rowHeader.className = 'table-row-header';
                    rowHeader.textContent = (rowIndex + 1).toString();
                    newRow.appendChild(rowHeader);
                    
                    // Добавляем ячейки строки
                    const cells = row.querySelectorAll('th, td');
                    cells.forEach((cell) => {
                        const newCell = document.createElement('div');
                        newCell.className = 'table-cell';
                        if (cell.tagName === 'TH') {
                            newCell.classList.add('table-header-cell');
                        }
                        newCell.innerHTML = cell.innerHTML;
                        newRow.appendChild(newCell);
                    });
                    
                    // Заполняем пустые ячейки, если их меньше чем столбцов
                    for (let i = cells.length; i < maxCols; i++) {
                        const emptyCell = document.createElement('div');
                        emptyCell.className = 'table-cell';
                        newRow.appendChild(emptyCell);
                    }
                    
                    newTable.appendChild(newRow);
                });
                
                // Заменяем старую таблицу новой
                wrapper.appendChild(newTable);
                table.style.display = 'none';
                
                // Отмечаем таблицу как обработанную
                table.dataset.addressesAdded = 'true';
            });
        }
        
        fetch('${fileUrlEscaped}')
            .then(response => response.arrayBuffer())
            .then(data => {
                const workbook = XLSX.read(data, { type: 'array' });
                const container = document.getElementById('excel-container');
                
                workbook.SheetNames.forEach(sheetName => {
                    const sheet = workbook.Sheets[sheetName];
                    const html = XLSX.utils.sheet_to_html(sheet);
                    
                    // Создаем заголовок безопасным способом
                    const header = document.createElement('h2');
                    header.textContent = 'Лист: ' + String(sheetName || '');
                    container.appendChild(header);
                    
                    // Создаем временный контейнер для HTML таблицы
                    const tempDiv = document.createElement('div');
                    tempDiv.innerHTML = html;
                    container.appendChild(tempDiv);
                });
                
                // Добавляем адреса к таблицам после рендеринга
                setTimeout(() => {
                    addTableAddresses();
                }, 100);
            })
            .catch(error => {
                const container = document.getElementById('excel-container');
                const errorMsg = document.createElement('p');
                errorMsg.textContent = 'Ошибка загрузки файла: ' + (error.message || 'Неизвестная ошибка');
                container.innerHTML = '';
                container.appendChild(errorMsg);
            });
    </script>
</body>
</html>`;
        
        res.send(htmlPage);
    } catch (error) {
        next(error);
    }
});

// Роут для раздачи оригинальных файлов (для Excel через SheetJS)
app.get('/files/*splat', (req, res, next) => {
    try {
        let filepath = req.params.splat || req.path.replace('/files/', '');
        filepath = decodeFilePath(filepath);
        const filePath = path.resolve(ORIGINAL_SRC_FILES_DIR, filepath);
        const srcFilesResolved = path.resolve(ORIGINAL_SRC_FILES_DIR);
        
        if (!filePath.startsWith(srcFilesResolved)) {
            return res.status(403).json({ error: 'Access denied' });
        }
        
        if (!fsSync.existsSync(filePath) || !fsSync.statSync(filePath).isFile()) {
            return res.status(404).json({ error: 'File not found' });
        }
        
        res.sendFile(filePath, (err) => {
            if (err) next(err);
        });
    } catch (error) {
        next(error);
    }
});

// Роут для просмотра PowerPoint (как последовательность изображений)
app.get('/view-ppt/*splat', async (req, res, next) => {
    try {
        let filepath = req.params.splat || req.path.replace('/view-ppt/', '');
        filepath = decodeFilePath(filepath);
        const fileId = req.query.file_id;
        
        // Находим файл используя findFileInfo
        const filesData = loadFilesData();
        const { fileInfo, filepath: normalizedPath } = findFileInfo(filesData, filepath, fileId);
        
        if (!normalizedPath) {
            const err = new Error('Файл не найден');
            err.status = 404;
            return next(err);
        }
        
        const originalFilePath = path.resolve(ORIGINAL_SRC_FILES_DIR, normalizedPath);
        const srcFilesResolved = path.resolve(ORIGINAL_SRC_FILES_DIR);
        
        // Проверка безопасности пути
        if (!originalFilePath.startsWith(srcFilesResolved)) {
            const err = new Error('Небезопасный путь к файлу');
            err.status = 403;
            return next(err);
        }
        
        // Проверяем существование файла
        if (!fsSync.existsSync(originalFilePath)) {
            const err = new Error('Файл не найден');
            err.status = 404;
            return next(err);
        }
        
        // Проверяем расширение
        const ext = path.extname(originalFilePath).toLowerCase();
        if (ext !== '.pptx' && ext !== '.ppt') {
            const err = new Error('Файл не является PowerPoint документом');
            err.status = 400;
            return next(err);
        }
        
        // Извлекаем слайды как изображения
        const imagePaths = await extractPptxSlidesAsImages(originalFilePath);
        
        if (imagePaths.length === 0) {
            const err = new Error('Не удалось извлечь слайды из презентации');
            err.status = 500;
            return next(err);
        }
        
        console.log(`[view-ppt] Найдено ${imagePaths.length} слайдов для ${path.basename(originalFilePath)}`);
        
        // Создаем относительные пути для веб-доступа
        const imageUrls = imagePaths.map(imgPath => {
            // Получаем относительный путь более надежным способом
            let relativePath = path.relative(PPTX_IMAGES_DIR, imgPath);
            // Нормализуем для веб-доступа (заменяем обратные слэши на прямые)
            relativePath = relativePath.replace(/\\/g, '/');
            // Убираем начальные точки и слэши, если есть
            relativePath = relativePath.replace(/^\.\.?\//, '');
            const url = `/pptx-images/${relativePath}`;
            console.log(`[view-ppt] Image URL: ${url} (from ${imgPath})`);
            return url;
        });
        
        // Формируем URL для скачивания
        const downloadUrl = `/download/${encodeURIComponent(normalizedPath)}${fileId ? `?file_id=${fileId}` : ''}`;
        const downloadUrlEscaped = JSON.stringify(downloadUrl).slice(1, -1);
        const downloadFileName = fileInfo ? fileInfo.name : path.basename(originalFilePath);
        const downloadFileNameEscaped = JSON.stringify(downloadFileName).slice(1, -1);
        
        // Отдаем HTML страницу с галереей изображений
        const html = `<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Презентация: ${path.basename(originalFilePath)}</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            background: #f5f5f5;
            padding: 20px;
        }
        .header {
            background: #fff;
            padding: 15px 20px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            border-radius: 8px;
            margin-bottom: 20px;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        .header h1 {
            font-size: 18px;
            color: #333;
            font-weight: 500;
        }
        .header-actions {
            display: flex;
            gap: 10px;
        }
        .btn {
            padding: 8px 16px;
            background: #0078d4;
            color: white;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            text-decoration: none;
            display: inline-block;
            font-size: 14px;
            transition: background 0.2s;
        }
        .btn:hover {
            background: #106ebe;
        }
        .btn-secondary {
            background: #6c757d;
        }
        .btn-secondary:hover {
            background: #5a6268;
        }
        .slides-container {
            display: flex;
            flex-direction: column;
            gap: 20px;
            max-width: 1200px;
            margin: 0 auto;
        }
        .slide {
            background: #fff;
            border-radius: 8px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            overflow: hidden;
        }
        .slide-header {
            padding: 15px 20px;
            background: #f8f9fa;
            border-bottom: 1px solid #e9ecef;
            font-weight: 500;
            color: #495057;
        }
        .slide-image {
            width: 100%;
            height: auto;
            display: block;
            max-height: 80vh;
            object-fit: contain;
        }
        .slide-number {
            color: #6c757d;
            font-size: 14px;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>${path.basename(originalFilePath)} <span class="slide-number">(${imageUrls.length} слайдов)</span></h1>
        <div class="header-actions">
            <a href="#" class="btn btn-secondary" onclick="downloadFile('${downloadUrlEscaped}', '${downloadFileNameEscaped}'); return false;">Скачать</a>
            <a href="/" class="btn">Назад к списку</a>
        </div>
    </div>
    <div class="slides-container">
        ${imageUrls.map((url, index) => `
            <div class="slide">
                <div class="slide-header">Слайд ${index + 1} из ${imageUrls.length}</div>
                <img src="${url}" alt="Слайд ${index + 1}" class="slide-image" loading="lazy">
            </div>
        `).join('')}
    </div>
    <script>
        // Функция для принудительного скачивания файла
        async function downloadFile(url, filename) {
            try {
                const response = await fetch(url);
                if (!response.ok) {
                    throw new Error('Ошибка при загрузке файла: ' + response.statusText);
                }
                const blob = await response.blob();
                const blobUrl = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = blobUrl;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(blobUrl);
            } catch (error) {
                alert('Ошибка при скачивании файла: ' + error.message);
                console.error('Download error:', error);
            }
        }
    </script>
</body>
</html>`;
        
        res.send(html);
    } catch (error) {
        console.error('Ошибка при обработке PowerPoint файла:', error);
        next(error);
    }
});

// Роут для раздачи изображений слайдов
app.get('/pptx-images/*splat', (req, res, next) => {
    try {
        // Извлекаем путь из оригинального URL, чтобы сохранить слэши
        // Используем req.originalUrl или req.url, чтобы получить полный путь
        let rawPath = req.originalUrl || req.url;
        let imagePath = rawPath.replace(/^\/pptx-images\//, '');
        
        // Убираем query string, если есть
        if (imagePath.includes('?')) {
            imagePath = imagePath.split('?')[0];
        }
        
        console.log(`[pptx-images] Original URL: ${req.originalUrl}`);
        console.log(`[pptx-images] Request URL: ${req.url}`);
        console.log(`[pptx-images] Request path: ${req.path}`);
        console.log(`[pptx-images] Params splat: ${req.params.splat}`);
        console.log(`[pptx-images] Raw extracted path: ${imagePath}`);
        
        // Декодируем URL-кодированные символы
        try {
            imagePath = decodeURIComponent(imagePath);
        } catch (e) {
            // Если декодирование не удалось, используем исходный путь
            console.warn(`[pptx-images] Failed to decode path: ${imagePath}, error: ${e.message}`);
        }
        
        // Нормализуем путь (заменяем обратные слэши на прямые для Windows)
        imagePath = imagePath.replace(/\\/g, '/');
        
        const fullPath = path.resolve(PPTX_IMAGES_DIR, imagePath);
        const imagesDirResolved = path.resolve(PPTX_IMAGES_DIR);
        
        console.log(`[pptx-images] Final decoded path: ${imagePath}`);
        console.log(`[pptx-images] Full path: ${fullPath}`);
        console.log(`[pptx-images] Base dir: ${imagesDirResolved}`);
        
        if (!fullPath.startsWith(imagesDirResolved)) {
            console.error(`[pptx-images] Access denied: ${fullPath} not in ${imagesDirResolved}`);
            return res.status(403).json({ error: 'Access denied' });
        }
        
        if (!fsSync.existsSync(fullPath) || !fsSync.statSync(fullPath).isFile()) {
            console.error(`[pptx-images] Image not found: ${fullPath}`);
            console.error(`[pptx-images] File exists: ${fsSync.existsSync(fullPath)}`);
            if (fsSync.existsSync(fullPath)) {
                const stats = fsSync.statSync(fullPath);
                console.error(`[pptx-images] Is file: ${stats.isFile()}, Is directory: ${stats.isDirectory()}`);
            }
            return res.status(404).json({ error: 'Image not found', path: fullPath });
        }
        
        console.log(`[pptx-images] Sending file: ${fullPath}`);
        res.sendFile(fullPath, (err) => {
            if (err) {
                console.error(`[pptx-images] Error sending file: ${err.message}`);
                next(err);
            } else {
                console.log(`[pptx-images] File sent successfully: ${fullPath}`);
            }
        });
    } catch (error) {
        console.error(`[pptx-images] Error: ${error.message}`);
        console.error(`[pptx-images] Stack: ${error.stack}`);
        next(error);
    }
});

// Глобальная обработка ошибок
app.use((err, req, res, next) => {
    // Логируем ошибку
    console.error(`[${new Date().toISOString()}] Ошибка:`, err);
    
    if (isDevelopment) {
        console.error('Стек ошибки:', err.stack);
    }
    
    if (res.headersSent) {
        return next(err);
    }
    
    // Для API endpoints возвращаем JSON
    if (req.path.startsWith('/api/')) {
        return res.status(err.status || 500).json({
            success: false,
            error: err.message || 'Internal server error',
            message: 'Внутренняя ошибка сервера',
            ...(isDevelopment && { stack: err.stack })
        });
    }
    
    // Для обычных страниц возвращаем HTML ошибку
    const status = err.status || 500;
    res.status(status).send(`
        <!DOCTYPE html>
        <html>
        <head><title>Ошибка ${status}</title></head>
        <body>
            <h1>Ошибка ${status}</h1>
            <p>${err.message || 'Внутренняя ошибка сервера'}</p>
            ${isDevelopment ? `<pre>${err.stack}</pre>` : ''}
        </body>
        </html>
    `);
});

// Обработка 404
app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({
            success: false,
            error: 'Not found',
            message: 'Ресурс не найден'
        });
    }
    res.status(404).send(`
        <!DOCTYPE html>
        <html>
        <head><title>404 - Не найдено</title></head>
        <body>
            <h1>404 - Страница не найдена</h1>
            <p>Запрашиваемый ресурс не найден.</p>
            <a href="/">Вернуться на главную</a>
        </body>
        </html>
    `);
});

// Запускаем сервер
const PORT = process.env.PORT || 5054;

async function startServer() {
    await ensureDirectories();
    
    // Первичная конвертация при старте
    console.log('\n=== Первичная конвертация файлов в MD при старте ===');
    try {
        if (fsSync.existsSync(ORIGINAL_SRC_FILES_DIR)) {
            console.log(`Сканирование и конвертация файлов из ${ORIGINAL_SRC_FILES_DIR} в ${RDY_FILES_DIR}...`);
            const convertedCount = await convertAllFilesToMd(ORIGINAL_SRC_FILES_DIR, RDY_FILES_DIR, true);
            console.log(`Конвертировано файлов: ${convertedCount}`);
        } else {
            console.log(`Директория ${ORIGINAL_SRC_FILES_DIR} не найдена, пропускаем конвертацию.`);
        }
    } catch (error) {
        console.error(`Ошибка при конвертации файлов в MD: ${error.message}`);
        if (isDevelopment) {
            console.error('Стек ошибки:', error.stack);
        }
    }
    
    app.listen(PORT, () => {
        console.log(`\n${'='.repeat(50)}`);
        console.log(`Сервер запущен в режиме: ${isDevelopment ? 'РАЗРАБОТКИ' : 'ПРОДАКШЕН'}`);
        console.log(`Порт: ${PORT}`);
        console.log(`URL: http://localhost:${PORT}`);
        console.log(`База данных SQLite: ${path.join(DATA_DIR, 'files.db')}`);
        console.log(`${'='.repeat(50)}\n`);
        
        if (isDevelopment) {
            console.log('Режим разработки включен:');
            console.log('  - Подробное логирование запросов');
            console.log('  - Отображение стеков ошибок');
            console.log('  - Используйте npm run dev для автоперезагрузки\n');
        }
    });
    
    // Обработка необработанных ошибок
    process.on('unhandledRejection', (reason, promise) => {
        console.error('Необработанное отклонение промиса:', reason);
        if (isDevelopment) {
            console.error('Промис:', promise);
        }
    });
    
    process.on('uncaughtException', (error) => {
        console.error('Необработанное исключение:', error);
        if (isDevelopment) {
            console.error('Стек:', error.stack);
        }
        db.close();
        process.exit(1);
    });
    
    // Закрытие БД при завершении процесса
    process.on('SIGINT', () => {
        console.log('\nЗакрытие базы данных...');
        db.close();
        process.exit(0);
    });
    
    process.on('SIGTERM', () => {
        console.log('\nЗакрытие базы данных...');
        db.close();
        process.exit(0);
    });
}

// Экспортируем для использования в других модулях
module.exports = { app, loadFilesData, RDY_FILES_DIR, ORIGINAL_SRC_FILES_DIR, markdown, db };

if (require.main === module) {
    startServer();
}
