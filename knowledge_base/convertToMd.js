const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');
const mammoth = require('mammoth');
const pdf = require('pdf-parse');
const XLSX = require('xlsx');
const AdmZip = require('adm-zip');

/**
 * Конвертирует файл в Markdown формат для просмотра в браузере
 * @param {string} filePath - Путь к файлу
 * @param {string} outputDir - Директория для сохранения MD файла (для PPTX нужна для изображений)
 * @returns {Promise<string>} Markdown контент
 */
async function convertToMarkdown(filePath, outputDir = null) {
    const ext = path.extname(filePath).toLowerCase();
    let mdContent = '';
    
    try {
        if (ext === '.txt') {
            // Простой текстовый файл
            const content = await fs.readFile(filePath, 'utf-8');
            mdContent = `\`\`\`text\n${content}\n\`\`\``;
        } else if (ext === '.md') {
            // Уже Markdown файл
            mdContent = await fs.readFile(filePath, 'utf-8');
        } else if (ext === '.docx') {
            // Word документ
            try {
                const dataBuffer = await fs.readFile(filePath);
                const result = await mammoth.convertToMarkdown({ buffer: dataBuffer });
                mdContent = result.value || '';
                // Показываем только важные предупреждения (не о нераспознанных стилях)
                if (result.messages && result.messages.length > 0) {
                    const importantMessages = result.messages.filter(msg => 
                        msg.type === 'error' || 
                        (msg.type === 'warning' && !msg.message.includes('Unrecognised') && !msg.message.includes('unrecognised'))
                    );
                    if (importantMessages.length > 0) {
                        console.warn(`Предупреждения при конвертации DOCX ${path.basename(filePath)}:`, importantMessages);
                    }
                }
            } catch (error) {
                console.error(`Ошибка при конвертации DOCX файла ${path.basename(filePath)}:`, error);
                mdContent = `*Ошибка при чтении DOCX файла: ${error.message || 'Неизвестная ошибка'}*`;
            }
        } else if (ext === '.pdf') {
            // PDF документ
            try {
                const dataBuffer = await fs.readFile(filePath);
                // Подавляем предупреждения от pdf-parse (TT: undefined function)
                const originalWarn = console.warn;
                const warnings = [];
                console.warn = function(...args) {
                    const msg = args.join(' ');
                    if (!msg.includes('TT: undefined function')) {
                        warnings.push(msg);
                    }
                };
                
                const pdfData = await pdf(dataBuffer);
                
                // Восстанавливаем console.warn
                console.warn = originalWarn;
                
                if (pdfData.text && pdfData.text.trim()) {
                    // Разбиваем на страницы (грубое приближение)
                    const pages = pdfData.text.split('\f');
                    const textParts = pages.map((pageText, index) => {
                        if (pageText.trim()) {
                            return `## Страница ${index + 1}\n\n${pageText.trim()}`;
                        }
                        return '';
                    }).filter(p => p);
                    mdContent = textParts.join('\n\n---\n\n');
                } else {
                    mdContent = '*Не удалось извлечь текст из PDF файла*';
                }
            } catch (error) {
                mdContent = `*Ошибка при чтении PDF файла: ${error.message}*`;
            }
        } else if (ext === '.xlsx' || ext === '.xls') {
            // Excel таблица
            try {
                const workbook = XLSX.readFile(filePath, { cellDates: true });
                const tables = [];
                
                workbook.SheetNames.forEach(sheetName => {
                    const sheet = workbook.Sheets[sheetName];
                    const sheetData = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
                    
                    if (sheetData.length > 0) {
                        tables.push(`## Лист: ${sheetName}\n`);
                        
                        // Создаем таблицу Markdown
                        const tableRows = [];
                        sheetData.forEach((row, rowIndex) => {
                            const rowValues = row.map(cell => String(cell || ''));
                            tableRows.push('| ' + rowValues.join(' | ') + ' |');
                            
                            // После первой строки добавляем разделитель
                            if (rowIndex === 0) {
                                const separator = '| ' + rowValues.map(() => '---').join(' | ') + ' |';
                                tableRows.push(separator);
                            }
                        });
                        
                        tables.push(tableRows.join('\n'));
                    }
                });
                
                mdContent = tables.join('\n\n');
            } catch (error) {
                mdContent = `*Ошибка при чтении Excel файла: ${error.message}*`;
            }
        } else if (ext === '.pptx' || ext === '.ppt') {
            // PowerPoint презентация - извлекаем слайды как изображения
            try {
                // Определяем базовую директорию для изображений (pptx_images)
                const BASE_DIR = path.resolve(__dirname);
                const PPTX_IMAGES_DIR = path.join(BASE_DIR, 'pptx_images');
                const pptxName = path.basename(filePath, path.extname(filePath));
                const imagesOutputDir = path.join(PPTX_IMAGES_DIR, pptxName);
                
                // Проверяем, есть ли уже извлеченные изображения
                let images = [];
                if (fsSync.existsSync(imagesOutputDir)) {
                    const files = await fs.readdir(imagesOutputDir);
                    images = files
                        .filter(f => /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(f))
                        .sort((a, b) => {
                            const numA = parseInt(a.match(/\d+/)?.[0] || '0');
                            const numB = parseInt(b.match(/\d+/)?.[0] || '0');
                            return numA - numB;
                        });
                }
                
                // Если изображений нет, извлекаем их
                if (images.length === 0) {
                    // Создаем директорию для изображений
                    await fs.mkdir(imagesOutputDir, { recursive: true });
                    
                    // Открываем PPTX как ZIP архив
                    const zip = new AdmZip(filePath);
                    const zipEntries = zip.getEntries();
                    
                    // Извлекаем изображения из ppt/media/
                    let slideIndex = 0;
                    
                    for (const entry of zipEntries) {
                        if (entry.entryName.startsWith('ppt/media/') && 
                            /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(entry.entryName)) {
                            // Используем тот же формат имен, что и в server.js
                            const imageName = `slide_${slideIndex + 1}_${path.basename(entry.entryName)}`;
                            const imagePath = path.join(imagesOutputDir, imageName);
                            
                            // Извлекаем изображение
                            const imageData = entry.getData();
                            await fs.writeFile(imagePath, imageData);
                            
                            images.push(imageName);
                            slideIndex++;
                        }
                    }
                    
                    // Если не нашли изображения в media, пробуем найти в других местах
                    if (images.length === 0) {
                        for (const entry of zipEntries) {
                            if (/\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(entry.entryName)) {
                                const imageName = `slide_${slideIndex + 1}_${path.basename(entry.entryName)}`;
                                const imagePath = path.join(imagesOutputDir, imageName);
                                
                                const imageData = entry.getData();
                                await fs.writeFile(imagePath, imageData);
                                
                                images.push(imageName);
                                slideIndex++;
                            }
                        }
                    }
                }
                
                if (images.length > 0) {
                    // Создаем Markdown с изображениями слайдов
                    const slides = images.map((imageName, index) => {
                        // Используем путь через /pptx-images/ для веб-доступа
                        const webPath = `/pptx-images/${pptxName}/${imageName}`;
                        return `## Слайд ${index + 1}\n\n![Слайд ${index + 1}](${webPath})`;
                    });
                    
                    mdContent = slides.join('\n\n---\n\n');
                } else {
                    mdContent = '*Не удалось извлечь изображения слайдов из презентации*';
                }
            } catch (error) {
                console.error(`Ошибка при конвертации PPTX: ${error.message}`);
                mdContent = `*Ошибка при чтении презентации: ${error.message}*`;
            }
        } else if (ext === '.json') {
            // JSON файл
            try {
                const content = await fs.readFile(filePath, 'utf-8');
                const data = JSON.parse(content);
                const jsonStr = JSON.stringify(data, null, 2);
                mdContent = `\`\`\`json\n${jsonStr}\n\`\`\``;
            } catch (error) {
                mdContent = `*Ошибка при чтении JSON файла: ${error.message}*`;
            }
        } else {
            // Для неизвестных форматов не обрабатываем
            throw new Error(`Формат файла ${ext} не поддерживается для конвертации в Markdown`);
        }
    } catch (error) {
        mdContent = `*Ошибка при обработке файла: ${error.message}*`;
    }
    
    // Добавляем заголовок с именем файла
    const filename = path.basename(filePath);
    const header = `# ${filename}\n\n---\n\n`;
    
    return header + mdContent;
}

module.exports = { convertToMarkdown };
