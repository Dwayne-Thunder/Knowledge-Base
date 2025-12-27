const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');
const crypto = require('crypto');
const mammoth = require('mammoth');
const pdf = require('pdf-parse');
const XLSX = require('xlsx');

// Маппинг категорий
const CATEGORY_MAP = {
    'Алгоритмы': ['алгоритм', 'интерполяция', 'транспортная', 'кодирование', 'трансцендентные'],
    'Базовая статистика': ['статистика', 'шапиро', 'уилк', 'нормализация', 'вейбулл', 'крускал', 'краскел', 'компоненты', 'box-cox', 'box cox', 'direct'],
    'Дискриминантный анализ': ['дискриминант', 'логистическ', 'регресси', 'дерево', 'решений', 'пробит', 'максимальное правдоподобие', 'нср', 'фишер'],
    'Дисперсионный анализ': ['дисперсионн', 'anova', 'lsd', 'нср', 'сопряженные', 'краскел', 'крускал'],
    'Регрессионный анализ': ['регресси', 'наименьших квадратов', 'мнк', 'омнк'],
    'Кластерный анализ': ['кластер', 'кластеризация', 'спектральная'],
    'Нейросети': ['нейросет', 'нейрон', 'сверточн', 'свёрточн', 'cnn'],
    'Общая алгебра': ['алгебра', 'изоморфизм', 'идеал', 'кольц', 'групп', 'кэли', 'криптография', 'монады'],
    'Технологии': ['технолог', 'etl', 'hadoop', 'spark', 'wsdl'],
    'ИИ': ['искусственн', 'нейросет', 'нейрон', 'машинное обучение', 'ml', 'ai'],
    'Практика': ['практика', 'отчёт', 'работа'],
    'Код': ['код', 'программирование', 'cpp', 'java', 'rust', 'python', 'javascript']
};

// Маппинг тегов
const TAG_MAP = {
    'статистика': ['статистика', 'дисперсионн', 'anova', 'регресси'],
    'машинное обучение': ['машинное обучение', 'нейросет', 'кластер', 'дерево решений'],
    'анализ данных': ['анализ', 'данные', 'регресси', 'дискриминант'],
    'визуализация': ['визуализация', 'график', 'диаграмм'],
    'тестирование': ['тест', 'проверка', 'гипотез', 'шапиро', 'уилк'],
    'очистка данных': ['очистка', 'выброс', 'нормализация', 'box-cox'],
    'алгоритмы': ['алгоритм', 'интерполяция', 'транспортная', 'кодирование'],
    'программирование': ['программирование', 'код', 'cpp', 'java', 'python'],
    'математика': ['алгебра', 'математика', 'идеал', 'группа', 'кольцо'],
    'практика': ['практика', 'отчёт', 'задание'],
    'etl': ['etl', 'hadoop', 'spark'],
    'веб-разработка': ['веб', 'сайт', 'html', 'css', 'javascript'],
    'нейросети': ['нейросет', 'нейрон', 'сверточн', 'cnn']
};

function getFileType(filename) {
    const ext = path.extname(filename).toLowerCase().replace('.', '');
    return ext || 'без расширения';
}

function detectCategory(filepath, filename) {
    const pathLower = filepath.toLowerCase();
    const nameLower = filename.toLowerCase();
    
    for (const [category, keywords] of Object.entries(CATEGORY_MAP)) {
        if (keywords.some(keyword => pathLower.includes(keyword) || nameLower.includes(keyword))) {
            return category;
        }
    }
    
    const parts = path.dirname(filepath).split(path.sep);
    if (parts.length > 0 && parts[parts.length - 1] in CATEGORY_MAP) {
        return parts[parts.length - 1];
    }
    
    return 'Разное';
}

function detectTags(filepath, filename) {
    const tags = new Set();
    const text = (filepath + ' ' + filename).toLowerCase();
    
    for (const [tag, keywords] of Object.entries(TAG_MAP)) {
        if (keywords.some(keyword => text.includes(keyword))) {
            tags.add(tag);
        }
    }
    
    const ext = getFileType(filename).toLowerCase();
    if (['docx', 'doc', 'pdf'].includes(ext)) tags.add('документ');
    if (['cpp', 'java', 'py', 'js', 'rs', 'cs'].includes(ext)) tags.add('исходный код');
    if (['zip', 'rar'].includes(ext)) tags.add('архив');
    if (['xlsx', 'xls'].includes(ext)) tags.add('таблица');
    if (['pptx', 'ppt'].includes(ext)) tags.add('презентация');
    
    return Array.from(tags);
}

function generateDescription(filename) {
    const name = path.basename(filename, path.extname(filename));
    return name.replace(/_/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
}

async function extractTextFromFile(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    let textContent = '';
    
    try {
        if (ext === '.txt' || ext === '.md') {
            textContent = await fs.readFile(filePath, 'utf-8');
        } else if (ext === '.docx') {
            try {
                const dataBuffer = await fs.readFile(filePath);
                const result = await mammoth.extractRawText({ buffer: dataBuffer });
                textContent = result.value || '';
            } catch (error) {
                console.warn(`  Предупреждение: не удалось извлечь текст из ${path.basename(filePath)}:`, error.message || error);
                // Не останавливаем процесс, просто пропускаем файл
                textContent = '';
            }
        } else if (ext === '.pdf') {
            try {
                const dataBuffer = await fs.readFile(filePath);
                // Подавляем предупреждения от pdf-parse (TT: undefined function)
                const originalWarn = console.warn;
                console.warn = function(...args) {
                    const msg = args.join(' ');
                    if (!msg.includes('TT: undefined function')) {
                        originalWarn.apply(console, args);
                    }
                };
                
                const pdfData = await pdf(dataBuffer);
                
                // Восстанавливаем console.warn
                console.warn = originalWarn;
                
                textContent = pdfData.text || '';
            } catch (error) {
                console.warn(`  Предупреждение: не удалось извлечь текст из ${path.basename(filePath)}: ${error.message}`);
            }
        } else if (ext === '.xlsx' || ext === '.xls') {
            try {
                const workbook = XLSX.readFile(filePath, { cellDates: true });
                const sheetTexts = [];
                for (const sheetName of workbook.SheetNames.slice(0, 5)) {
                    const sheet = workbook.Sheets[sheetName];
                    const sheetData = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
                    const cellsText = sheetData.slice(0, 1000)
                        .map(row => row.filter(cell => cell !== null && cell !== '').map(String).join(' '))
                        .filter(row => row.trim());
                    if (cellsText.length > 0) {
                        sheetTexts.push(`[${sheetName}] ` + cellsText.join(' '));
                    }
                }
                textContent = sheetTexts.join('\n');
            } catch (error) {
                console.warn(`  Предупреждение: не удалось извлечь текст из ${path.basename(filePath)}: ${error.message}`);
            }
        } else if (['.cpp', '.java', '.py', '.js', '.rs', '.cs', '.html', '.css'].includes(ext)) {
            try {
                textContent = await fs.readFile(filePath, 'utf-8');
            } catch (error) {
                console.warn(`  Предупреждение: не удалось прочитать ${path.basename(filePath)}: ${error.message}`);
            }
        }
    } catch (error) {
        console.warn(`  Ошибка при обработке ${path.basename(filePath)}: ${error.message}`);
    }
    
    if (textContent) {
        textContent = textContent.replace(/\s+/g, ' ').trim();
        const maxLength = 50000;
        if (textContent.length > maxLength) {
            textContent = textContent.substring(0, maxLength) + '... [текст обрезан]';
        }
    }
    
    return textContent;
}

async function scanFiles(rootDir) {
    const filesData = [];
    const rootPath = path.resolve(rootDir);
    
    if (!fsSync.existsSync(rootPath)) {
        console.error(`Ошибка: папка ${rootDir} не существует`);
        return filesData;
    }
    
    const supportedExtensions = new Set([
        '.docx', '.doc', '.pdf', '.xlsx', '.xls', '.pptx', '.ppt',
        '.txt', '.md', '.cpp', '.java', '.py', '.js', '.rs', '.cs',
        '.html', '.css', '.zip', '.rar', '.odt'
    ]);
    
    async function processDirectory(dir) {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        
        for (const entry of entries) {
            if (entry.name.startsWith('.')) continue;
            
            const fullPath = path.join(dir, entry.name);
            
            if (entry.isDirectory()) {
                await processDirectory(fullPath);
            } else if (entry.isFile()) {
                const ext = path.extname(entry.name).toLowerCase();
                // Пропускаем файлы без расширения - они не нужны в базе знаний
                if (!ext || ext === '') {
                    continue;
                }
                // Обрабатываем только файлы с известными расширениями
                if (supportedExtensions.has(ext)) {
                    try {
                        // Вычисляем относительный путь от корня src_files
                        const relPath = path.relative(rootPath, fullPath);
                        
                        process.stdout.write(`Обработка: ${entry.name}... `);
                        const textContent = await extractTextFromFile(fullPath);
                        
                        // Для категорий и тегов используем полный относительный путь
                        const fullRelPath = 'src_files/' + relPath.replace(/\\/g, '/');
                        const category = detectCategory(fullRelPath, entry.name);
                        const tags = detectTags(fullRelPath, entry.name);
                        
                        const stats = await fs.stat(fullPath);
                        
                        const fileInfo = {
                            id: crypto.createHash('md5').update(fullRelPath).digest('hex'),
                            name: entry.name,
                            title: generateDescription(entry.name),
                            path: fullRelPath,
                            type: getFileType(entry.name),
                            category: category,
                            tags: tags,
                            description: generateDescription(entry.name),
                            size: `${(stats.size / (1024 * 1024)).toFixed(2)} МБ`,
                            modified: new Date(stats.mtime).toLocaleString('ru-RU', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit'
                            }).replace(',', ''),
                            content: textContent,
                            hasContent: textContent.length > 0
                        };
                        
                        filesData.push(fileInfo);
                        console.log(`✓ (${textContent.length} символов)`);
                    } catch (error) {
                        console.warn(`  Ошибка при обработке ${entry.name}:`, error.message);
                        // Продолжаем обработку других файлов
                    }
                }
            }
        }
    }
    
    await processDirectory(rootPath);
    return filesData;
}

async function main() {
    const scriptDir = __dirname;
    let srcFilesDir;
    
    if (fsSync.existsSync('/app/src_files')) {
        srcFilesDir = '/app/src_files';
    } else {
        const parentSrc = path.join(scriptDir, '..', 'src_files');
        srcFilesDir = fsSync.existsSync(parentSrc) ? parentSrc : path.join(scriptDir, 'src_files');
    }
    
    console.log('=== Генерация базы знаний ===\n');
    console.log(`Сканирование папки: ${srcFilesDir}\n`);
    
    console.log('Проверка библиотек:');
    console.log(`  mammoth (DOCX): ✓`);
    console.log(`  pdf-parse (PDF): ✓`);
    console.log(`  xlsx (XLSX): ✓`);
    console.log(`  pptx: ✗ (не поддерживается, используйте конвертацию в MD)\n`);
    
    const filesData = await scanFiles(srcFilesDir);
    
    console.log(`Найдено файлов: ${filesData.length}`);
    
    const dataDir = path.join(scriptDir, 'data');
    await fs.mkdir(dataDir, { recursive: true });
    
    // Сохраняем в SQLite
    const db = require('./database');
    db.initialize();
    db.saveFilesBatch(filesData);
    
    const dbPath = path.join(dataDir, 'files.db');
    console.log(`Данные сохранены в SQLite: ${dbPath}`);
    
    // Также сохраняем в JSON для совместимости (опционально)
    const jsonPath = path.join(dataDir, 'files.json');
    await fs.writeFile(jsonPath, JSON.stringify(filesData, null, 2), 'utf-8');
    console.log(`Резервная копия в JSON: ${jsonPath}`);
    
    // Генерируем data.js для обратной совместимости
    const jsDir = path.join(scriptDir, 'js');
    await fs.mkdir(jsDir, { recursive: true });
    const jsPath = path.join(jsDir, 'data.js');
    const jsContent = `// Автоматически сгенерированные данные о файлах\n// Обновлено: ${new Date().toISOString()}\n// ВНИМАНИЕ: Данные теперь хранятся в SQLite (data/files.db)\n\nconst filesData = ${JSON.stringify(filesData, null, 2)};\n`;
    await fs.writeFile(jsPath, jsContent, 'utf-8');
    console.log(`JavaScript данные сохранены в: ${jsPath}`);
    
    // Закрываем БД
    db.close();
    
    // Статистика
    const categories = {};
    const tagsCount = {};
    const typesCount = {};
    
    filesData.forEach(file => {
        categories[file.category] = (categories[file.category] || 0) + 1;
        file.tags.forEach(tag => tagsCount[tag] = (tagsCount[tag] || 0) + 1);
        typesCount[file.type] = (typesCount[file.type] || 0) + 1;
    });
    
    console.log('\n=== Статистика ===');
    console.log(`\nКатегории (${Object.keys(categories).length}):`);
    Object.entries(categories)
        .sort((a, b) => b[1] - a[1])
        .forEach(([cat, count]) => console.log(`  ${cat}: ${count}`));
    
    console.log(`\nТеги (${Object.keys(tagsCount).length}):`);
    Object.entries(tagsCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .forEach(([tag, count]) => console.log(`  ${tag}: ${count}`));
    
    console.log(`\nТипы файлов (${Object.keys(typesCount).length}):`);
    Object.entries(typesCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .forEach(([type, count]) => console.log(`  ${type}: ${count}`));
}

if (require.main === module) {
    main().catch(error => {
        console.error('Критическая ошибка:', error);
        process.exit(1);
    });
}

module.exports = { scanFiles, extractTextFromFile };
