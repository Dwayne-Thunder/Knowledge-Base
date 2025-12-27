const fs = require('fs').promises;
const path = require('path');
const { convertToMarkdown } = require('./convertToMd');

/**
 * Конвертирует все поддерживаемые файлы из src_dir в MD в output_dir
 * @param {string} srcDir - Путь к директории с исходными файлами
 * @param {string} outputDir - Путь к директории для сохранения MD файлов
 * @param {boolean} verbose - Выводить ли информацию о процессе
 * @returns {Promise<number>} Количество сконвертированных файлов
 */
async function convertAllFilesToMd(srcDir, outputDir, verbose = true) {
    const srcPath = path.resolve(srcDir);
    const outputPath = path.resolve(outputDir);
    
    // Создаем выходную директорию если её нет
    try {
        await fs.mkdir(outputPath, { recursive: true });
    } catch (error) {
        // Игнорируем ошибку, если директория уже существует
    }
    
    try {
        await fs.access(srcPath);
    } catch (error) {
        console.error(`ОШИБКА: Директория ${srcDir} не найдена!`);
        return 0;
    }
    
    // Поддерживаемые расширения для конвертации (PDF исключен - открывается напрямую)
    const supportedExtensions = new Set([
        '.docx', '.doc', '.xlsx', '.xls', '.pptx', '.ppt',
        '.txt', '.md', '.json', '.html', '.css', '.js', '.py', '.java',
        '.cpp', '.cs', '.rs', '.c', '.h', '.hpp'
    ]);
    
    // Папки и файлы, которые нужно игнорировать
    const ignoredPaths = new Set([
        'db_data', 'node_modules', '.git', '.vscode', '.idea',
        '__pycache__', '.venv', 'venv', 'env', '.env',
        'dist', 'build', '.next', '.cache', 'coverage'
    ]);
    
    let convertedCount = 0;
    let skippedCount = 0;
    let skippedByFormat = new Map(); // Группировка пропущенных файлов по формату
    let errorCount = 0;
    
    if (verbose) {
        console.log('\n' + '='.repeat(60));
        console.log(`Конвертация файлов из ${srcDir} в ${outputDir}`);
        console.log('='.repeat(60) + '\n');
    }
    
    // Рекурсивно сканируем все файлы
    async function processDirectory(dir) {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        
        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            const relPath = path.relative(srcPath, fullPath);
            
            // Пропускаем скрытые файлы и системные папки
            if (entry.name.startsWith('.') || ignoredPaths.has(entry.name.toLowerCase())) {
                continue;
            }
            
            // Пропускаем папки, которые явно являются служебными (db_data и т.д.)
            if (entry.isDirectory()) {
                const dirParts = relPath.split(path.sep);
                if (dirParts.some(part => ignoredPaths.has(part.toLowerCase()))) {
                    continue;
                }
                await processDirectory(fullPath);
            } else if (entry.isFile()) {
                const ext = path.extname(entry.name).toLowerCase();
                
                // Пропускаем файлы без расширения или с неизвестным форматом
                if (!ext || !supportedExtensions.has(ext)) {
                    skippedCount++;
                    // Группируем по расширению для компактного вывода
                    const formatKey = ext || '(без расширения)';
                    skippedByFormat.set(formatKey, (skippedByFormat.get(formatKey) || 0) + 1);
                    // Не выводим каждый файл отдельно, только если очень подробный режим
                    continue;
                }
                
                // Определяем относительный путь для сохранения структуры папок
                const relPath = path.relative(srcPath, fullPath);
                
                // Создаем соответствующий путь в выходной директории
                // Меняем расширение на .md
                const mdPath = path.join(outputPath, relPath.replace(/\.[^.]+$/, '.md'));
                
                // Создаем родительские директории если нужно
                const mdDir = path.dirname(mdPath);
                try {
                    await fs.mkdir(mdDir, { recursive: true });
                } catch (error) {
                    // Игнорируем ошибку, если директория уже существует
                }
                
                // Проверяем, нужно ли конвертировать (если MD файл новее оригинала, пропускаем)
                try {
                    const originalStats = await fs.stat(fullPath);
                    const mdStats = await fs.stat(mdPath);
                    
                    // Проверяем, нет ли в файле старых ошибок Python
                    try {
                        const mdContent = await fs.readFile(mdPath, 'utf-8');
                        const hasPythonError = mdContent.includes('No module named') || 
                                             (mdContent.includes('python') && mdContent.includes('Ошибка')) ||
                                             (mdContent.includes('docx') && mdContent.includes('Ошибка при чтении') && mdContent.length < 200);
                        
                        if (mdStats.mtime >= originalStats.mtime && !hasPythonError) {
                            skippedCount++;
                            if (verbose) {
                                console.log(`  [Пропущено] ${relPath} (уже конвертирован)`);
                            }
                            continue;
                        }
                        if (hasPythonError && verbose) {
                            console.log(`  [Переконвертация] ${relPath} (удаление старых ошибок)`);
                        }
                    } catch (readError) {
                        // Если не удалось прочитать MD файл, переконвертируем
                        if (verbose) {
                            console.log(`  [Переконвертация] ${relPath} (ошибка чтения MD файла)`);
                        }
                    }
                } catch (error) {
                    // Файл не существует, нужно конвертировать
                }
                
                try {
                    if (verbose) {
                        const mdRelPath = path.relative(outputPath, mdPath);
                        console.log(`  [Конвертация] ${relPath} -> ${mdRelPath}`);
                    }
                    
                    // Подавляем предупреждения о нераспознанных стилях DOCX
                    const originalWarn = console.warn;
                    console.warn = function(...args) {
                        const msg = args.join(' ');
                        // Показываем только важные предупреждения
                        if (!msg.includes('Unrecognised') && 
                            !msg.includes('unrecognised') && 
                            !msg.includes('TT: undefined function')) {
                            originalWarn.apply(console, args);
                        }
                    };
                    
                    const mdContent = await convertToMarkdown(fullPath, outputPath);
                    
                    // Восстанавливаем console.warn
                    console.warn = originalWarn;
                    
                    // Сохраняем MD файл
                    await fs.writeFile(mdPath, mdContent, 'utf-8');
                    
                    convertedCount++;
                } catch (error) {
                    errorCount++;
                    if (verbose) {
                        console.log(`  [ОШИБКА] ${relPath}: ${error.message}`);
                    }
                }
            }
        }
    }
    
    await processDirectory(srcPath);
    
    if (verbose) {
        console.log('\n' + '='.repeat(60));
        console.log('Конвертация завершена:');
        console.log(`  ✓ Конвертировано: ${convertedCount}`);
        console.log(`  ⊘ Пропущено: ${skippedCount}`);
        if (skippedByFormat.size > 0 && skippedCount > 10) {
            console.log(`\n  Пропущенные форматы:`);
            const sortedFormats = Array.from(skippedByFormat.entries())
                .sort((a, b) => b[1] - a[1])
                .slice(0, 10); // Показываем только топ-10
            sortedFormats.forEach(([format, count]) => {
                console.log(`    ${format}: ${count} файлов`);
            });
            if (skippedByFormat.size > 10) {
                console.log(`    ... и ещё ${skippedByFormat.size - 10} форматов`);
            }
        }
        console.log(`  ✗ Ошибок: ${errorCount}`);
        console.log('='.repeat(60) + '\n');
    }
    
    return convertedCount;
}

// Если запускается как скрипт
if (require.main === module) {
    const BASE_DIR = __dirname;
    
    // Путь к исходным файлам
    let srcDir;
    if (process.platform !== 'win32' && require('fs').existsSync('/app/src_files')) {
        srcDir = '/app/src_files';
    } else {
        const parentSrc = path.join(BASE_DIR, '..', 'src_files');
        const localSrc = path.join(BASE_DIR, 'src_files');
        
        try {
            require('fs').accessSync(parentSrc);
            srcDir = parentSrc;
        } catch {
            try {
                require('fs').accessSync(localSrc);
                srcDir = localSrc;
            } catch {
                srcDir = path.join(BASE_DIR, '..', 'src_files');
            }
        }
    }
    
    // Путь для сохранения MD файлов
    const outputDir = path.join(BASE_DIR, 'rdy_files');
    
    // Запускаем конвертацию
    convertAllFilesToMd(srcDir, outputDir, true)
        .then(count => {
            process.exit(count >= 0 ? 0 : 1);
        })
        .catch(error => {
            console.error('Критическая ошибка:', error);
            process.exit(1);
        });
}

module.exports = { convertAllFilesToMd };
