const Database = require('better-sqlite3');
const path = require('path');
const fsSync = require('fs');

const BASE_DIR = __dirname;
const DATA_DIR = path.join(BASE_DIR, 'data');
const DB_PATH = path.join(DATA_DIR, 'files.db');

// Создаем директорию, если её нет
if (!fsSync.existsSync(DATA_DIR)) {
    fsSync.mkdirSync(DATA_DIR, { recursive: true });
}

// Инициализация базы данных
let db = null;

function getDatabase() {
    if (!db) {
        db = new Database(DB_PATH);
        db.pragma('journal_mode = WAL'); // Включаем WAL режим для лучшей производительности
        
        // Создаем таблицу, если её нет
        initializeDatabase();
    }
    return db;
}

function initializeDatabase() {
    const db = getDatabase();
    
    // Создаем таблицу files
    db.exec(`
        CREATE TABLE IF NOT EXISTS files (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            path TEXT NOT NULL,
            title TEXT,
            type TEXT,
            category TEXT,
            description TEXT,
            content TEXT,
            hasContent INTEGER DEFAULT 0,
            size TEXT,
            modified TEXT,
            userCreated INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        
        CREATE TABLE IF NOT EXISTS file_tags (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            file_id TEXT NOT NULL,
            tag TEXT NOT NULL,
            FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE,
            UNIQUE(file_id, tag)
        );
        
        CREATE INDEX IF NOT EXISTS idx_file_path ON files(path);
        CREATE INDEX IF NOT EXISTS idx_file_category ON files(category);
        CREATE INDEX IF NOT EXISTS idx_file_type ON files(type);
        CREATE INDEX IF NOT EXISTS idx_file_tags_file_id ON file_tags(file_id);
    `);
    
    // Проверяем, есть ли колонка userCreated, и добавляем её если нет
    try {
        const columns = db.prepare("PRAGMA table_info(files)").all();
        const hasUserCreated = columns.some(col => col.name === 'userCreated');
        if (!hasUserCreated) {
            db.exec('ALTER TABLE files ADD COLUMN userCreated INTEGER DEFAULT 0');
            console.log('[DB] Добавлена колонка userCreated');
        }
    } catch (error) {
        // Игнорируем ошибку, если колонка уже существует
        console.log('[DB] Колонка userCreated уже существует или ошибка:', error.message);
    }
}

// Загрузка всех файлов
function loadFilesData() {
    const db = getDatabase();
    
    try {
        const files = db.prepare('SELECT * FROM files ORDER BY name').all();
        
        // Загружаем теги для каждого файла
        const getTagsStmt = db.prepare('SELECT tag FROM file_tags WHERE file_id = ?');
        
        // Фильтруем файлы без расширения - они не нужны в базе знаний
        const path = require('path');
        return files
            .filter(file => {
                // Проверяем, есть ли расширение у файла
                const ext = path.extname(file.name || '').toLowerCase();
                return ext && ext !== '';
            })
            .map(file => {
                const tags = getTagsStmt.all(file.id).map(row => row.tag);
                return {
                    ...file,
                    tags: tags,
                    hasContent: file.hasContent === 1,
                    userCreated: file.userCreated === 1
                };
            });
    } catch (error) {
        console.error(`[loadFilesData] Ошибка загрузки данных: ${error.message}`);
        return [];
    }
}

// Сохранение файла
function saveFile(fileData) {
    const db = getDatabase();
    const transaction = db.transaction(() => {
        // Сохраняем основной файл
        const stmt = db.prepare(`
            INSERT OR REPLACE INTO files (
                id, name, path, title, type, category, description, 
                content, hasContent, size, modified, userCreated, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        `);
        
        stmt.run(
            fileData.id,
            fileData.name,
            fileData.path,
            fileData.title || fileData.name,
            fileData.type || 'файл',
            fileData.category || null,
            fileData.description || null,
            fileData.content || null,
            fileData.hasContent ? 1 : 0,
            fileData.size || null,
            fileData.modified || null,
            fileData.userCreated ? 1 : 0
        );
        
        // Удаляем старые теги
        db.prepare('DELETE FROM file_tags WHERE file_id = ?').run(fileData.id);
        
        // Добавляем новые теги
        if (fileData.tags && Array.isArray(fileData.tags) && fileData.tags.length > 0) {
            const tagStmt = db.prepare('INSERT INTO file_tags (file_id, tag) VALUES (?, ?)');
            for (const tag of fileData.tags) {
                if (tag && tag.trim()) {
                    tagStmt.run(fileData.id, tag.trim());
                }
            }
        }
    });
    
    transaction();
}

// Обновление файла
function updateFile(fileId, updates) {
    const db = getDatabase();
    const transaction = db.transaction(() => {
        // Обновляем основные поля
        const fields = [];
        const values = [];
        
        Object.keys(updates).forEach(key => {
            if (key !== 'id' && key !== 'tags') {
                fields.push(`${key} = ?`);
                if (key === 'hasContent') {
                    values.push(updates[key] ? 1 : 0);
                } else {
                    values.push(updates[key]);
                }
            }
        });
        
        if (fields.length > 0) {
            fields.push('updated_at = CURRENT_TIMESTAMP');
            values.push(fileId);
            
            const sql = `UPDATE files SET ${fields.join(', ')} WHERE id = ?`;
            db.prepare(sql).run(...values);
        }
        
        // Обновляем теги, если они есть
        if (updates.tags !== undefined) {
            db.prepare('DELETE FROM file_tags WHERE file_id = ?').run(fileId);
            
            if (Array.isArray(updates.tags) && updates.tags.length > 0) {
                const tagStmt = db.prepare('INSERT INTO file_tags (file_id, tag) VALUES (?, ?)');
                for (const tag of updates.tags) {
                    if (tag && tag.trim()) {
                        tagStmt.run(fileId, tag.trim());
                    }
                }
            }
        }
    });
    
    transaction();
}

// Удаление файла
function deleteFile(fileId) {
    const db = getDatabase();
    const transaction = db.transaction(() => {
        db.prepare('DELETE FROM file_tags WHERE file_id = ?').run(fileId);
        db.prepare('DELETE FROM files WHERE id = ?').run(fileId);
    });
    
    transaction();
}

// Удаление файлов из базы, которых больше нет в src_files или rdy_files (только файлы, не созданные пользователем)
function deleteFilesByPaths(srcFilesDir, rdyFilesDir, userCreatedFilesDir) {
    const db = getDatabase();
    const fsSync = require('fs');
    const path = require('path');
    
    // Получаем все файлы из базы, которые НЕ созданы пользователем
    const allFiles = db.prepare(`
        SELECT id, path, userCreated 
        FROM files 
        WHERE userCreated = 0 OR userCreated IS NULL
    `).all();
    
    let deletedCount = 0;
    const transaction = db.transaction(() => {
        const deleteTagsStmt = db.prepare('DELETE FROM file_tags WHERE file_id = ?');
        const deleteFileStmt = db.prepare('DELETE FROM files WHERE id = ?');
        
        for (const file of allFiles) {
            let exists = false;
            let fullPath = null;
            
            // Обрабатываем файлы из src_files
            if (file.path.startsWith('src_files/')) {
                const relativePath = file.path.substring(10); // Убираем 'src_files/'
                fullPath = path.join(srcFilesDir, relativePath);
                exists = fsSync.existsSync(fullPath);
            }
            // Обрабатываем файлы из rdy_files (но не user_created)
            else if (file.path.startsWith('rdy_files/') && !file.path.startsWith('rdy_files/user_created/')) {
                const relativePath = file.path.substring(10); // Убираем 'rdy_files/'
                fullPath = path.join(rdyFilesDir, relativePath);
                exists = fsSync.existsSync(fullPath);
            }
            // Обрабатываем старые пути rdy_files/user_created/ 
            // Такие файлы должны иметь userCreated = 1, но на всякий случай обрабатываем
            else if (file.path.startsWith('rdy_files/user_created/')) {
                // Проверяем новое расположение (user_created)
                const relativePath = file.path.substring(24); // Убираем 'rdy_files/user_created/'
                fullPath = path.join(userCreatedFilesDir, relativePath);
                exists = fsSync.existsSync(fullPath);
                // Если не найдено в новом месте, проверяем старое (для обратной совместимости)
                if (!exists) {
                    const oldPath = path.join(rdyFilesDir, 'user_created', relativePath);
                    exists = fsSync.existsSync(oldPath);
                }
            }
            // Обрабатываем файлы из user_created (новый формат)
            else if (file.path.startsWith('user_created/')) {
                const relativePath = file.path.substring(13); // Убираем 'user_created/'
                fullPath = path.join(userCreatedFilesDir, relativePath);
                exists = fsSync.existsSync(fullPath);
            }
            // Для неизвестных путей пропускаем
            else {
                continue;
            }
            
            if (!exists && fullPath) {
                // Файл не существует, удаляем из базы
                deleteTagsStmt.run(file.id);
                deleteFileStmt.run(file.id);
                deletedCount++;
                console.log(`[DB] Удален несуществующий файл: ${file.path}`);
            }
        }
    });
    
    transaction();
    
    if (deletedCount > 0) {
        console.log(`[DB] Удалено несуществующих файлов из базы: ${deletedCount}`);
    }
    
    return deletedCount;
}

// Получение файла по ID
function getFileById(fileId) {
    const db = getDatabase();
    const file = db.prepare('SELECT * FROM files WHERE id = ?').get(fileId);
    
    if (!file) {
        return null;
    }
    
    const tags = db.prepare('SELECT tag FROM file_tags WHERE file_id = ?').all(fileId).map(row => row.tag);
    
    return {
        ...file,
        tags: tags,
        hasContent: file.hasContent === 1
    };
}

// Массовое сохранение файлов (для миграции)
function saveFilesBatch(filesArray) {
    const db = getDatabase();
    const transaction = db.transaction((files) => {
        const fileStmt = db.prepare(`
            INSERT OR REPLACE INTO files (
                id, name, path, title, type, category, description, 
                content, hasContent, size, modified, userCreated
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        
        const tagStmt = db.prepare('INSERT OR IGNORE INTO file_tags (file_id, tag) VALUES (?, ?)');
        const deleteTagsStmt = db.prepare('DELETE FROM file_tags WHERE file_id = ?');
        
        for (const file of files) {
            fileStmt.run(
                file.id,
                file.name,
                file.path,
                file.title || file.name,
                file.type || 'файл',
                file.category || null,
                file.description || null,
                file.content || null,
                file.hasContent ? 1 : 0,
                file.size || null,
                file.modified || null,
                file.userCreated ? 1 : 0
            );
            
            // Удаляем старые теги
            deleteTagsStmt.run(file.id);
            
            // Добавляем новые теги
            if (file.tags && Array.isArray(file.tags)) {
                for (const tag of file.tags) {
                    if (tag && tag.trim()) {
                        tagStmt.run(file.id, tag.trim());
                    }
                }
            }
        }
    });
    
    transaction(filesArray);
}

// Миграция данных из JSON в SQLite
function migrateFromJSON() {
    const jsonPath = path.join(DATA_DIR, 'files.json');
    
    if (!fsSync.existsSync(jsonPath)) {
        console.log('[migrateFromJSON] JSON файл не найден, миграция не требуется');
        return;
    }
    
    try {
        const jsonContent = fsSync.readFileSync(jsonPath, 'utf-8');
        const files = JSON.parse(jsonContent);
        
        if (!Array.isArray(files) || files.length === 0) {
            console.log('[migrateFromJSON] JSON файл пуст, миграция не требуется');
            return;
        }
        
        console.log(`[migrateFromJSON] Начинаем миграцию ${files.length} файлов из JSON в SQLite...`);
        saveFilesBatch(files);
        console.log('[migrateFromJSON] Миграция завершена успешно');
        
        // Создаем резервную копию JSON файла
        const backupPath = path.join(DATA_DIR, 'files.json.backup');
        fsSync.copyFileSync(jsonPath, backupPath);
        console.log(`[migrateFromJSON] Создана резервная копия: ${backupPath}`);
    } catch (error) {
        console.error(`[migrateFromJSON] Ошибка миграции: ${error.message}`);
    }
}

// Удаление файлов без расширения из БД
function removeFilesWithoutExtension() {
    const db = getDatabase();
    const path = require('path');
    
    try {
        const allFiles = db.prepare('SELECT id, name FROM files').all();
        let removedCount = 0;
        
        for (const file of allFiles) {
            const ext = path.extname(file.name || '').toLowerCase();
            if (!ext || ext === '') {
                // Удаляем файл без расширения
                deleteFile(file.id);
                removedCount++;
            }
        }
        
        if (removedCount > 0) {
            console.log(`[DB] Удалено файлов без расширения: ${removedCount}`);
        }
    } catch (error) {
        console.error(`[DB] Ошибка при удалении файлов без расширения: ${error.message}`);
    }
}

// Инициализация при первом запуске
function initialize() {
    getDatabase();
    
    // Удаляем файлы без расширения из БД
    removeFilesWithoutExtension();
    
    // Проверяем, есть ли данные в БД
    const db = getDatabase();
    const count = db.prepare('SELECT COUNT(*) as count FROM files').get().count;
    
    if (count === 0) {
        // Если БД пуста, пытаемся мигрировать из JSON
        migrateFromJSON();
        // После миграции снова удаляем файлы без расширения
        removeFilesWithoutExtension();
    }
}

// Закрытие соединения
function close() {
    if (db) {
        db.close();
        db = null;
    }
}

module.exports = {
    getDatabase,
    initialize,
    loadFilesData,
    saveFile,
    updateFile,
    deleteFile,
    getFileById,
    saveFilesBatch,
    migrateFromJSON,
    removeFilesWithoutExtension,
    deleteFilesByPaths,
    close
};

