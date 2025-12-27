// Глобальные переменные
let allFiles = [];
let filteredFiles = [];
let activeFilters = {
    categories: new Set(),
    tags: new Set(),
    types: new Set()
};
let currentView = 'all';

// Инициализация приложения
document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
});

async function initializeApp() {
    try {
        // Загружаем данные о файлах
        await loadFilesData();
        
        // Настраиваем обработчики событий
        setupEventListeners();
        
        // Отображаем файлы
        displayFiles();
        
        // Инициализируем фильтры ПОСЛЕ загрузки данных
        initializeFilters();
        
        document.getElementById('loading').style.display = 'none';
    } catch (error) {
        console.error('Ошибка инициализации:', error);
        document.getElementById('loading').innerHTML = 
            '<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><p>Ошибка загрузки данных</p></div>';
    }
}

async function loadFilesData() {
    // Загружаем данные из data.js (генерируется скриптом)
    if (typeof filesData !== 'undefined' && Array.isArray(filesData) && filesData.length > 0) {
        // Просто используем данные как есть, без агрессивной очистки
        allFiles = filesData;
        filteredFiles = [...allFiles];
    } else {
        // Если данных нет, пробуем загрузить из JSON
        try {
            const response = await fetch('data/files.json');
            if (response.ok) {
                const data = await response.json();
                if (Array.isArray(data) && data.length > 0) {
                    allFiles = data;
                    filteredFiles = [...allFiles];
                } else {
                    throw new Error('Данные пусты');
                }
            } else {
                throw new Error('Файл не найден');
            }
        } catch (error) {
            console.error('Ошибка загрузки данных:', error);
            allFiles = [];
            filteredFiles = [];
            showNoDataMessage();
        }
    }
}

function showNoDataMessage() {
    const loading = document.getElementById('loading');
    loading.innerHTML = `
        <div class="empty-state">
            <i class="fas fa-exclamation-circle"></i>
            <h2>Данные не найдены</h2>
            <p>Для работы базы знаний необходимо сгенерировать данные о файлах.</p>
            <p style="margin-top: 20px;">
                <strong>Инструкция:</strong>
            </p>
            <ol style="text-align: left; max-width: 500px; margin: 20px auto;">
                <li>Запустите скрипт <code>generateData.js</code> или <code>npm run generate-data</code></li>
                <li>Дождитесь завершения сканирования файлов</li>
                <li>Обновите эту страницу</li>
            </ol>
            <p style="color: #7f8c8d; font-size: 14px;">
                Скрипт находится в папке <code>knowledge_base</code>
            </p>
        </div>
    `;
}

function setupEventListeners() {
    // Поиск
    const searchInput = document.getElementById('searchInput');
    const searchBtn = document.getElementById('searchBtn');
    
    searchInput.addEventListener('input', handleSearch);
    searchBtn.addEventListener('click', handleSearch);
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSearch();
    });
    
    // Навигация
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
            e.target.closest('.nav-btn').classList.add('active');
            currentView = e.target.closest('.nav-btn').dataset.view;
            handleViewChange();
        });
    });
    
    // Кнопка сброса фильтров
    document.getElementById('clearFilters').addEventListener('click', clearFilters);
    
    // Модальное окно
    const modal = document.getElementById('fileModal');
    
    window.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.style.display = 'none';
        }
    });
}

function handleSearch() {
    const query = document.getElementById('searchInput').value.toLowerCase().trim();
    
    if (!query) {
        applyFilters();
        return;
    }
    
    // Разбиваем запрос на слова для более точного поиска
    const queryWords = query.split(/\s+/).filter(word => word.length > 0);
    
    filteredFiles = allFiles.filter(file => {
        // Поиск по метаданным
        const title = (file.title || file.name || '').toLowerCase();
        const category = (file.category || '').toLowerCase();
        const tags = (file.tags || []).join(' ').toLowerCase();
        const path = (file.path || '').toLowerCase();
        const description = (file.description || '').toLowerCase();
        
        let matchesMetadata = false;
        // Проверяем, что все слова запроса встречаются в метаданных
        if (queryWords.length > 0) {
            const metadataText = (title + ' ' + category + ' ' + tags + ' ' + path + ' ' + description);
            matchesMetadata = queryWords.every(word => metadataText.includes(word));
        }
        
        // Поиск по содержимому документа
        let matchesContent = false;
        if (file.content) {
            const content = file.content.toLowerCase();
            // Проверяем, что все слова запроса встречаются в содержимом
            matchesContent = queryWords.every(word => content.includes(word));
            
            // Сохраняем информацию о совпадениях для подсветки
            if (matchesContent) {
                file._searchMatches = findMatchesInContent(file.content, query);
            }
        }
        
        return matchesMetadata || matchesContent;
    });
    
    // Сортируем результаты: сначала те, где найдено в метаданных, потом в содержимом
    filteredFiles.sort((a, b) => {
        const aHasMetadata = queryWords.some(word => 
            (a.title + ' ' + a.name + ' ' + a.category).toLowerCase().includes(word)
        );
        const bHasMetadata = queryWords.some(word => 
            (b.title + ' ' + b.name + ' ' + b.category).toLowerCase().includes(word)
        );
        
        if (aHasMetadata && !bHasMetadata) return -1;
        if (!aHasMetadata && bHasMetadata) return 1;
        return 0;
    });
    
    displayFiles();
}

function findMatchesInContent(content, query) {
    // Находим фрагменты текста с найденными словами для подсветки
    const queryWords = query.toLowerCase().split(/\s+/).filter(w => w.length > 2); // Минимум 3 символа
    if (queryWords.length === 0) return [];
    
    const contentLower = content.toLowerCase();
    const matches = [];
    const seenPositions = new Set(); // Избегаем дублирования
    
    queryWords.forEach(word => {
        let index = 0;
        let foundCount = 0;
        
        while ((index = contentLower.indexOf(word, index)) !== -1 && foundCount < 3) {
            // Пропускаем если уже показали совпадение рядом
            if (!seenPositions.has(index)) {
                // Извлекаем фрагмент текста вокруг найденного слова (150 символов до и после)
                const start = Math.max(0, index - 150);
                const end = Math.min(content.length, index + word.length + 150);
                const fragment = content.substring(start, end);
                
                matches.push({
                    word: word,
                    position: index,
                    fragment: fragment,
                    highlightedFragment: highlightText(fragment, word)
                });
                
                // Отмечаем позиции в радиусе 300 символов как использованные
                for (let i = Math.max(0, index - 300); i < Math.min(content.length, index + 300); i++) {
                    seenPositions.add(i);
                }
                
                foundCount++;
            }
            
            index += word.length;
        }
    });
    
    // Сортируем по позиции и берем первые 3 уникальных фрагмента
    matches.sort((a, b) => a.position - b.position);
    return matches.slice(0, 3);
}

function highlightText(text, query) {
    // Подсвечиваем найденные слова в тексте (работаем с сырым текстом)
    const words = query.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    let highlighted = text;
    
    words.forEach(word => {
        // Экранируем специальные символы для regex, но оставляем регистронезависимый поиск
        const escapedWord = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(${escapedWord})`, 'gi');
        
        // Находим все совпадения и заменяем
        highlighted = highlighted.replace(regex, '<mark>$1</mark>');
    });
    
    return highlighted;
}

function initializeFilters() {
    if (!allFiles || allFiles.length === 0) {
        console.warn('initializeFilters: нет данных для фильтров');
        return;
    }
    
    // Собираем уникальные категории, теги и типы с подсчетом
    const categoryMap = new Map();
    const tagMap = new Map();
    const typeMap = new Map();
    
    allFiles.forEach(file => {
        // Категория
        if (file && file.category) {
            const cat = String(file.category).trim();
            if (cat && cat !== 'undefined' && cat !== 'null') {
                categoryMap.set(cat, (categoryMap.get(cat) || 0) + 1);
            }
        }
        
        // Теги
        if (file && Array.isArray(file.tags)) {
            file.tags.forEach(tag => {
                if (tag) {
                    const tagStr = String(tag).trim();
                    if (tagStr && tagStr !== 'undefined' && tagStr !== 'null') {
                        tagMap.set(tagStr, (tagMap.get(tagStr) || 0) + 1);
                    }
                }
            });
        }
        
        // Тип
        if (file && file.type) {
            const type = String(file.type).trim();
            if (type && type !== 'undefined' && type !== 'null') {
                typeMap.set(type, (typeMap.get(type) || 0) + 1);
            }
        }
    });
    
    // Отображаем фильтры категорий
    renderFilterSection('categoryFilters', categoryMap, 'category');
    
    // Отображаем фильтры тегов
    renderTagSection('tagFilters', tagMap);
    
    // Отображаем фильтры типов
    renderFilterSection('typeFilters', typeMap, 'type');
    
    // Обновляем статистику
    updateStats();
}

function renderFilterSection(containerId, dataMap, filterType) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    container.innerHTML = '';
    
    if (dataMap.size === 0) {
        container.innerHTML = '<div class="filter-empty">Нет данных</div>';
        return;
    }
    
    // Сортируем по количеству (по убыванию), затем по названию
    const sorted = Array.from(dataMap.entries())
        .sort((a, b) => {
            if (b[1] !== a[1]) return b[1] - a[1]; // Сначала по количеству
            return a[0].localeCompare(b[0]); // Затем по названию
        });
    
    sorted.forEach(([value, count]) => {
        const item = document.createElement('div');
        item.className = 'filter-item';
        item.setAttribute('data-value', value);
        item.innerHTML = `
            <span>${escapeHtml(value)}</span>
            <span class="count">${count}</span>
        `;
        item.addEventListener('click', function() {
            toggleFilter(filterType, value, this);
        });
        container.appendChild(item);
    });
}

function renderTagSection(containerId, tagMap) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    container.innerHTML = '';
    
    if (tagMap.size === 0) {
        container.innerHTML = '<div class="filter-empty">Нет тегов</div>';
        return;
    }
    
    // Сортируем по количеству (по убыванию), затем по названию
    const sorted = Array.from(tagMap.entries())
        .sort((a, b) => {
            if (b[1] !== a[1]) return b[1] - a[1];
            return a[0].localeCompare(b[0]);
        });
    
    sorted.forEach(([tag, count]) => {
        const tagEl = document.createElement('span');
        tagEl.className = 'tag-filter';
        tagEl.setAttribute('data-value', tag);
        tagEl.textContent = `${tag} (${count})`;
        tagEl.addEventListener('click', function() {
            toggleFilter('tags', tag, this);
        });
        container.appendChild(tagEl);
    });
}


function toggleFilter(filterType, value, element) {
    const filterSet = activeFilters[filterType];
    
    if (filterSet.has(value)) {
        filterSet.delete(value);
        element.classList.remove('active');
    } else {
        filterSet.add(value);
        element.classList.add('active');
    }
    
    applyFilters();
}

function applyFilters() {
    filteredFiles = allFiles.filter(file => {
        if (!file) return false;
        
        // Проверка категории
        if (activeFilters.categories.size > 0) {
            const fileCategory = file.category ? String(file.category).trim() : '';
            if (!fileCategory || !activeFilters.categories.has(fileCategory)) {
                return false;
            }
        }
        
        // Проверка тегов
        if (activeFilters.tags.size > 0) {
            const fileTags = Array.isArray(file.tags) ? file.tags.map(t => String(t).trim()) : [];
            const hasMatchingTag = Array.from(activeFilters.tags).some(activeTag => 
                fileTags.includes(String(activeTag).trim())
            );
            if (!hasMatchingTag) return false;
        }
        
        // Проверка типа
        if (activeFilters.types.size > 0) {
            const fileType = file.type ? String(file.type).trim() : '';
            if (!fileType || !activeFilters.types.has(fileType)) {
                return false;
            }
        }
        
        return true;
    });
    
    displayFiles();
}

function clearFilters() {
    activeFilters.categories.clear();
    activeFilters.tags.clear();
    activeFilters.types.clear();
    
    document.querySelectorAll('.filter-item, .tag-filter').forEach(el => {
        el.classList.remove('active');
    });
    
    document.getElementById('searchInput').value = '';
    filteredFiles = [...allFiles];
    displayFiles();
}

function handleViewChange() {
    const wikiContent = document.getElementById('wikiContent');
    const filesGrid = document.getElementById('filesGrid');
    
    switch (currentView) {
        case 'wiki':
            displayWiki();
            wikiContent.style.display = 'block';
            filesGrid.style.display = 'none';
            break;
        case 'categories':
            displayByCategories();
            wikiContent.style.display = 'none';
            filesGrid.style.display = 'grid';
            break;
        case 'tags':
            displayByTags();
            wikiContent.style.display = 'none';
            filesGrid.style.display = 'grid';
            break;
        default:
            displayFiles();
            wikiContent.style.display = 'none';
            filesGrid.style.display = 'grid';
    }
}

function displayFiles() {
    const grid = document.getElementById('filesGrid');
    
    if (filteredFiles.length === 0) {
        grid.innerHTML = `
            <div class="empty-state" style="grid-column: 1/-1;">
                <i class="fas fa-inbox"></i>
                <p>Файлы не найдены</p>
            </div>
        `;
        return;
    }
    
    grid.innerHTML = filteredFiles.map(file => createFileCard(file)).join('');
    
    // Добавляем обработчики клика на карточки
    document.querySelectorAll('.file-card').forEach((card, index) => {
        card.addEventListener('click', () => showFileDetails(filteredFiles[index]));
    });
}

function createFileCard(file) {
    const icon = getFileIcon(file.type);
    const tags = (file.tags || []).map(tag => 
        `<span class="file-tag">${tag}</span>`
    ).join('');
    
    // Показываем фрагменты найденного текста, если есть совпадения в содержимом
    let contentMatches = '';
    if (file._searchMatches && file._searchMatches.length > 0) {
        contentMatches = `
            <div class="search-matches">
                <div class="search-matches-label"><i class="fas fa-search"></i> Найдено в содержимом:</div>
                ${file._searchMatches.map(match => {
                    // Безопасно обрабатываем HTML с подсветкой
                    const safeFragment = escapeHtmlButKeepHighlight(match.highlightedFragment);
                    return `<div class="search-match-fragment">...${safeFragment}...</div>`;
                }).join('')}
            </div>
        `;
    }
    
    const hasContentBadge = file.hasContent ? 
        '<span class="content-badge" title="Доступен полнотекстовый поиск"><i class="fas fa-file-alt"></i></span>' : '';
    
    return `
        <div class="file-card">
            <div class="file-type">${file.type || 'файл'} ${hasContentBadge}</div>
            <div class="file-card-header">
                <i class="fas ${icon} file-icon"></i>
                <div class="file-title">${escapeHtml(file.title || file.name || 'Без названия')}</div>
            </div>
            ${file.category ? `<span class="file-category">${escapeHtml(file.category)}</span>` : ''}
            <div class="file-path">${escapeHtml(file.path || '')}</div>
            ${file.description ? `<div class="file-description">${escapeHtml(file.description.substring(0, 100))}${file.description.length > 100 ? '...' : ''}</div>` : ''}
            ${contentMatches}
            ${tags ? `<div class="file-tags">${tags}</div>` : ''}
        </div>
    `;
}

// Функция для форматирования содержимого вики (простой markdown-like)
function formatWikiContent(content) {
    if (!content) return '';
    
    let formatted = escapeHtml(content);
    
    // Заголовки (## Заголовок)
    formatted = formatted.replace(/^##\s+(.+)$/gm, '<h3 class="wiki-content-h3">$1</h3>');
    formatted = formatted.replace(/^###\s+(.+)$/gm, '<h4 class="wiki-content-h4">$1</h4>');
    formatted = formatted.replace(/^####\s+(.+)$/gm, '<h5 class="wiki-content-h5">$1</h5>');
    
    // Жирный текст (**текст**)
    formatted = formatted.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    
    // Курсив (*текст*)
    formatted = formatted.replace(/\*(.+?)\*/g, '<em>$1</em>');
    
    // Списки
    formatted = formatted.replace(/^[-*]\s+(.+)$/gm, '<li>$1</li>');
    formatted = formatted.replace(/(<li>.*<\/li>)/s, '<ul class="wiki-list">$1</ul>');
    
    // Нумерованные списки
    formatted = formatted.replace(/^\d+\.\s+(.+)$/gm, '<li>$1</li>');
    
    // Параграфы (двойной перенос строки)
    formatted = formatted.replace(/\n\n/g, '</p><p class="wiki-paragraph">');
    formatted = '<p class="wiki-paragraph">' + formatted + '</p>';
    
    // Очистка пустых параграфов
    formatted = formatted.replace(/<p class="wiki-paragraph"><\/p>/g, '');
    
    return formatted;
}

// Функция для создания ссылок на связанные статьи
function createWikiLinks(text, allFiles) {
    if (!text) return text;
    
    // Находим упоминания названий файлов и создаем ссылки
    allFiles.forEach(file => {
        const title = file.title || file.name;
        if (title && title.length > 3) {
            const regex = new RegExp(`\\b${escapeRegex(title)}\\b`, 'gi');
            const fileId = allFiles.findIndex(f => f.path === file.path);
            text = text.replace(regex, `<a href="#wiki-article-${fileId}" class="wiki-link" onclick="scrollToWikiArticle(${fileId}); return false;">${title}</a>`);
        }
    });
    
    return text;
}

function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function displayWiki() {
    const wikiContent = document.getElementById('wikiContent');
    
    // Группируем файлы по категориям для вики
    const groupedByCategory = {};
    filteredFiles.forEach(file => {
        const category = file.category || 'Без категории';
        if (!groupedByCategory[category]) {
            groupedByCategory[category] = [];
        }
        groupedByCategory[category].push(file);
    });
    
    if (Object.keys(groupedByCategory).length === 0) {
        wikiContent.innerHTML = '<div class="empty-state"><i class="fas fa-inbox"></i><p>Нет данных для отображения</p></div>';
        return;
    }
    
    // Создаем оглавление
    let tocHtml = '<div class="wiki-toc"><h3><i class="fas fa-list"></i> Оглавление</h3><ul class="wiki-toc-list">';
    Object.keys(groupedByCategory).sort().forEach((category, catIndex) => {
        const categoryId = `wiki-category-${catIndex}`;
        tocHtml += `<li><a href="#${categoryId}" onclick="document.getElementById('${categoryId}').scrollIntoView({behavior: 'smooth'}); return false;">${escapeHtml(category)}</a> <span class="wiki-toc-count">(${groupedByCategory[category].length})</span></li>`;
    });
    tocHtml += '</ul></div>';
    
    let html = `
        <div class="wiki-header">
            <h2><i class="fas fa-book-open"></i> Вики по материалам</h2>
            <p>Структурированная база знаний с содержимым документов</p>
        </div>
        ${tocHtml}
    `;
    
    // Создаем статьи по категориям
    Object.keys(groupedByCategory).sort().forEach((category, catIndex) => {
        const files = groupedByCategory[category];
        const categoryId = `wiki-category-${catIndex}`;
        const allTags = new Set();
        files.forEach(f => {
            if (f.tags) f.tags.forEach(t => allTags.add(t));
        });
        
        html += `<div class="wiki-category-section" id="${categoryId}">
            <h2 class="wiki-category-title">
                <i class="fas fa-folder-open"></i> ${escapeHtml(category)}
                <span class="wiki-category-meta">${files.length} ${files.length === 1 ? 'материал' : files.length < 5 ? 'материала' : 'материалов'}</span>
            </h2>`;
        
        // Статьи в категории
        files.forEach((file, fileIndex) => {
            const globalIndex = allFiles.findIndex(f => f.path === file.path);
            const articleId = `wiki-article-${globalIndex}`;
            
            // Получаем содержимое файла
            let contentHtml = '';
            if (file.content && file.hasContent) {
                const contentPreview = file.content.length > 5000 
                    ? file.content.substring(0, 5000) + '\n\n... [продолжение в файле]'
                    : file.content;
                contentHtml = formatWikiContent(contentPreview);
            } else if (file.description) {
                contentHtml = `<p class="wiki-paragraph">${escapeHtml(file.description)}</p>`;
            }
            
            html += `
                <article class="wiki-article" id="${articleId}">
                    <header class="wiki-article-header">
                        <h3 class="wiki-article-title">
                            <i class="fas ${getFileIcon(file.type)}"></i>
                            ${escapeHtml(file.title || file.name || 'Без названия')}
                        </h3>
                        <div class="wiki-article-meta">
                            <span class="wiki-article-type"><i class="fas fa-file"></i> ${escapeHtml(file.type || 'файл')}</span>
                            ${file.modified ? `<span class="wiki-article-date"><i class="fas fa-calendar"></i> ${formatDate(file.modified)}</span>` : ''}
                        </div>
                    </header>
                    
                    ${file.description && (!file.content || !file.hasContent) ? `
                        <div class="wiki-article-description">
                            <p>${escapeHtml(file.description)}</p>
                        </div>
                    ` : ''}
                    
                    ${contentHtml ? `
                        <div class="wiki-article-content">
                            <h4 class="wiki-content-section-title"><i class="fas fa-align-left"></i> Содержимое:</h4>
                            <div class="wiki-content-text">${contentHtml}</div>
                        </div>
                    ` : ''}
                    
                    <footer class="wiki-article-footer">
                        ${file.tags && file.tags.length > 0 ? `
                            <div class="wiki-article-tags">
                                <strong><i class="fas fa-tags"></i> Теги:</strong>
                                ${file.tags.map(tag => `<span class="file-tag wiki-tag">${escapeHtml(tag)}</span>`).join('')}
                            </div>
                        ` : ''}
                        
                        <div class="wiki-article-actions">
                            <button class="wiki-action-btn" onclick="openFile('${file.path.replace(/\\/g, '/')}')">
                                <i class="fas fa-external-link-alt"></i> Открыть файл
                            </button>
                            <button class="wiki-action-btn" onclick="showFileDetails(allFiles[${globalIndex}])">
                                <i class="fas fa-info-circle"></i> Подробнее
                            </button>
                        </div>
                    </footer>
                </article>
            `;
        });
        
        // Теги категории
        if (allTags.size > 0) {
            html += `
                <div class="wiki-category-tags">
                    <strong><i class="fas fa-tags"></i> Все теги категории:</strong>
                    ${Array.from(allTags).sort().map(tag => 
                        `<span class="file-tag wiki-tag">${escapeHtml(tag)}</span>`
                    ).join('')}
                </div>
            `;
        }
        
        html += '</div>';
    });
    
    wikiContent.innerHTML = html;
    
    // Функция для прокрутки к статье
    window.scrollToWikiArticle = function(articleIndex) {
        const articleId = `wiki-article-${articleIndex}`;
        const element = document.getElementById(articleId);
        if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'start' });
            // Подсвечиваем статью
            element.style.backgroundColor = '#fff3cd';
            setTimeout(() => {
                element.style.backgroundColor = '';
            }, 2000);
        }
    };
}

function displayByCategories() {
    // Группируем файлы по категориям
    const groupedByCategory = {};
    filteredFiles.forEach(file => {
        const category = file.category || 'Без категории';
        if (!groupedByCategory[category]) {
            groupedByCategory[category] = [];
        }
        groupedByCategory[category].push(file);
    });
    
    const grid = document.getElementById('filesGrid');
    
    if (Object.keys(groupedByCategory).length === 0) {
        grid.innerHTML = `
            <div class="empty-state" style="grid-column: 1/-1;">
                <i class="fas fa-inbox"></i>
                <p>Нет данных для отображения</p>
            </div>
        `;
        return;
    }
    
    let html = '';
    Object.keys(groupedByCategory).sort().forEach(category => {
        const files = groupedByCategory[category];
        html += `
            <div class="category-section" style="grid-column: 1/-1; margin-bottom: 30px;">
                <h3 class="category-title" style="padding: 15px; background: linear-gradient(135deg, var(--category-color), var(--secondary-color)); color: white; border-radius: 8px; margin-bottom: 15px;">
                    <i class="fas fa-folder"></i> ${escapeHtml(category)} 
                    <span style="font-size: 14px; opacity: 0.9;">(${files.length} ${files.length === 1 ? 'файл' : files.length < 5 ? 'файла' : 'файлов'})</span>
                </h3>
                <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 15px;">
                    ${files.map(file => createFileCard(file)).join('')}
                </div>
            </div>
        `;
    });
    
    grid.innerHTML = html;
    
    // Добавляем обработчики клика на карточки
    let currentIndex = 0;
    Object.keys(groupedByCategory).sort().forEach(category => {
        groupedByCategory[category].forEach((file, idx) => {
            const card = document.querySelectorAll('.file-card')[currentIndex];
            if (card) {
                card.addEventListener('click', () => showFileDetails(file));
            }
            currentIndex++;
        });
    });
}

function displayByTags() {
    // Группируем файлы по тегам
    const groupedByTag = {};
    filteredFiles.forEach(file => {
        const tags = file.tags || [];
        if (tags.length === 0) {
            const noTag = 'Без тегов';
            if (!groupedByTag[noTag]) {
                groupedByTag[noTag] = [];
            }
            groupedByTag[noTag].push(file);
        } else {
            tags.forEach(tag => {
                if (!groupedByTag[tag]) {
                    groupedByTag[tag] = [];
                }
                groupedByTag[tag].push(file);
            });
        }
    });
    
    const grid = document.getElementById('filesGrid');
    
    if (Object.keys(groupedByTag).length === 0) {
        grid.innerHTML = `
            <div class="empty-state" style="grid-column: 1/-1;">
                <i class="fas fa-inbox"></i>
                <p>Нет данных для отображения</p>
            </div>
        `;
        return;
    }
    
    let html = '';
    Object.keys(groupedByTag).sort().forEach(tag => {
        const files = groupedByTag[tag];
        html += `
            <div class="tag-section" style="grid-column: 1/-1; margin-bottom: 30px;">
                <h3 class="tag-title" style="padding: 15px; background: linear-gradient(135deg, var(--tag-color), var(--secondary-color)); color: white; border-radius: 8px; margin-bottom: 15px;">
                    <i class="fas fa-tag"></i> ${escapeHtml(tag)} 
                    <span style="font-size: 14px; opacity: 0.9;">(${files.length} ${files.length === 1 ? 'файл' : files.length < 5 ? 'файла' : 'файлов'})</span>
                </h3>
                <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 15px;">
                    ${files.map(file => createFileCard(file)).join('')}
                </div>
            </div>
        `;
    });
    
    grid.innerHTML = html;
    
    // Добавляем обработчики клика на карточки
    let currentIndex = 0;
    Object.keys(groupedByTag).sort().forEach(tag => {
        groupedByTag[tag].forEach((file, idx) => {
            const card = document.querySelectorAll('.file-card')[currentIndex];
            if (card) {
                card.addEventListener('click', () => showFileDetails(file));
            }
            currentIndex++;
        });
    });
}

function showFileDetails(file) {
    const modal = document.getElementById('fileModal');
    const modalBody = document.getElementById('modalBody');
    
    const icon = getFileIcon(file.type);
    const tags = (file.tags || []).map(tag => 
        `<span class="file-tag" onclick="filterByTag('${tag}')">${escapeHtml(tag)}</span>`
    ).join('');
    
    modalBody.innerHTML = `
        <h2><i class="fas ${icon}"></i> ${escapeHtml(file.title || file.name || 'Без названия')}</h2>
        
        <div class="modal-section">
            <h3><i class="fas fa-info-circle"></i> Информация о файле</h3>
            <table class="info-table">
                <tr><td><strong>Путь:</strong></td><td><code>${escapeHtml(file.path || 'Не указан')}</code></td></tr>
                <tr><td><strong>Тип:</strong></td><td>${escapeHtml(file.type || 'Не указан')}</td></tr>
                ${file.category ? `<tr><td><strong>Категория:</strong></td><td><span class="file-category">${escapeHtml(file.category)}</span></td></tr>` : ''}
                ${(file.size !== undefined && file.size !== null && !isNaN(file.size)) ? `<tr><td><strong>Размер:</strong></td><td>${formatFileSize(file.size)}</td></tr>` : ''}
                ${(file.modified !== undefined && file.modified !== null && file.modified !== '') ? `<tr><td><strong>Изменен:</strong></td><td>${formatDate(file.modified)}</td></tr>` : ''}
            </table>
        </div>
        
        ${file.description ? `
            <div class="modal-section">
                <h3><i class="fas fa-align-left"></i> Описание</h3>
                <p>${escapeHtml(file.description)}</p>
            </div>
        ` : ''}
        
        ${file.content && file.hasContent ? `
            <div class="modal-section">
                <h3><i class="fas fa-file-alt"></i> Содержимое документа</h3>
                <div class="file-content-preview">
                    <p style="color: #7f8c8d; font-size: 12px; margin-bottom: 10px;">
                        <i class="fas fa-info-circle"></i> Показано до ${formatFileSize(file.content.length)} текста
                        ${file.content.length > 50000 ? ' (текст обрезан)' : ''}
                    </p>
                    <div class="content-text" style="max-height: 400px; overflow-y: auto; padding: 15px; background-color: #f8f9fa; border-radius: 5px; font-family: monospace; font-size: 13px; white-space: pre-wrap; word-wrap: break-word;">
                        ${escapeHtml(file.content.substring(0, 10000))}${file.content.length > 10000 ? '\n\n... [текст обрезан для просмотра]' : ''}
                    </div>
                </div>
            </div>
        ` : ''}
        
        ${tags ? `
            <div class="modal-section">
                <h3><i class="fas fa-tags"></i> Теги</h3>
                <div class="file-tags">${tags}</div>
            </div>
        ` : ''}
        
        <div class="modal-section">
            <h3><i class="fas fa-link"></i> Действия</h3>
            <button class="action-btn" onclick="openFile('${file.path.replace(/\\/g, '/')}')">
                <i class="fas fa-external-link-alt"></i> Открыть файл
            </button>
            ${file.category ? `
                <button class="action-btn" onclick="filterByCategory('${file.category}')">
                    <i class="fas fa-filter"></i> Показать все файлы категории
                </button>
            ` : ''}
        </div>
    `;
    
    modal.style.display = 'block';
}

function filterByTag(tag) {
    activeFilters.tags.clear();
    activeFilters.tags.add(tag);
    document.getElementById('searchInput').value = '';
    document.querySelectorAll('.tag-filter').forEach(el => {
        if (el.textContent.includes(tag)) {
            el.classList.add('active');
        } else {
            el.classList.remove('active');
        }
    });
    applyFilters();
    document.getElementById('fileModal').style.display = 'none';
    document.querySelector('[data-view="all"]').click();
}

function filterByCategory(category) {
    activeFilters.categories.clear();
    activeFilters.categories.add(category);
    document.getElementById('searchInput').value = '';
    document.querySelectorAll('.filter-item').forEach(el => {
        if (el.textContent.includes(category)) {
            el.classList.add('active');
        } else {
            el.classList.remove('active');
        }
    });
    applyFilters();
    document.getElementById('fileModal').style.display = 'none';
    document.querySelector('[data-view="all"]').click();
}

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

function openFile(path, inNewTab = true) {
    // Используем API endpoint для просмотра файлов
    // Путь может быть полным (src_files/...) или относительным
    let fileUrl;
    
    // Определяем расширение файла
    const fileExtension = path.split('.').pop().toLowerCase();
    
    // Нормализуем путь
    let normalizedPath = path;
    if (normalizedPath.startsWith('src_files/')) {
        normalizedPath = normalizedPath.substring(10);
    }
    
    // Архивы сразу скачиваем
    const archiveExtensions = ['zip', 'rar', '7z', 'tar', 'gz', 'bz2'];
    if (archiveExtensions.includes(fileExtension)) {
        // Находим файл в данных для получения правильного имени
        const file = allFiles.find(f => f.path === path || f.path.replace(/\\/g, '/') === path.replace(/\\/g, '/'));
        const fileName = file ? (file.name || path.split('/').pop() || path.split('\\').pop()) : path.split('/').pop() || path.split('\\').pop();
        const downloadUrl = `/download/${encodeURIComponent(normalizedPath)}${file && file.id ? `?file_id=${file.id}` : ''}`;
        downloadFile(downloadUrl, fileName);
        return;
    }
    
    // PPTX и PPT файлы открываем через специальный роут для просмотра слайдов
    if (fileExtension === 'pptx' || fileExtension === 'ppt') {
        fileUrl = `/view-ppt/${normalizedPath}`;
    } else {
        // Текстовые документы, которые открываем как MD
        const textDocumentExtensions = ['docx', 'doc', 'txt', 'pdf', 'xlsx', 'xls', 'json', 'md'];
        
        if (textDocumentExtensions.includes(fileExtension)) {
            fileUrl = `/view/${normalizedPath}`;
        } else {
            // Для остальных файлов открываем как обычно
            fileUrl = `/files/${normalizedPath}`;
        }
    }
    
    // Открываем файл
    if (inNewTab) {
        // Открываем в новой вкладке
        const newWindow = window.open(fileUrl, '_blank');
        if (!newWindow) {
            // Если открытие блокируется (блокировщик всплывающих окон), открываем в текущей вкладке
            window.location.href = fileUrl;
        }
    } else {
        // Открываем в той же вкладке (можно вернуться назад)
        window.location.href = fileUrl;
    }
}

function updateStats() {
    document.getElementById('fileCount').textContent = `${allFiles.length} файлов`;
    
    const categories = new Set(allFiles.map(f => f.category).filter(Boolean));
    document.getElementById('categoryCount').textContent = `${categories.size} категорий`;
    
    const tags = new Set();
    allFiles.forEach(f => {
        if (f.tags) f.tags.forEach(t => tags.add(t));
    });
    document.getElementById('tagCount').textContent = `${tags.size} тегов`;
}

// Вспомогательные функции
function getFileIcon(type) {
    const iconMap = {
        'docx': 'fa-file-word',
        'doc': 'fa-file-word',
        'pdf': 'fa-file-pdf',
        'xlsx': 'fa-file-excel',
        'xls': 'fa-file-excel',
        'pptx': 'fa-file-powerpoint',
        'ppt': 'fa-file-powerpoint',
        'txt': 'fa-file-alt',
        'zip': 'fa-file-archive',
        'rar': 'fa-file-archive',
        'cpp': 'fa-file-code',
        'java': 'fa-file-code',
        'js': 'fa-file-code',
        'cs': 'fa-file-code',
        'rs': 'fa-file-code',
        'py': 'fa-file-code',
        'html': 'fa-file-code',
        'css': 'fa-file-code',
        'fbx': 'fa-cube',
        'mus': 'fa-music',
        'odt': 'fa-file-alt'
    };
    
    return iconMap[type?.toLowerCase()] || 'fa-file';
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
}

function escapeHtmlButKeepHighlight(text) {
    // Экранирует HTML, но сохраняет теги <mark>
    if (!text) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;')
        .replace(/&lt;mark&gt;/g, '<mark>')
        .replace(/&lt;\/mark&gt;/g, '</mark>');
}

function formatFileSize(bytes) {
    if (bytes === undefined || bytes === null || isNaN(bytes) || bytes === '') return 'Неизвестно';
    bytes = Number(bytes);
    if (isNaN(bytes)) return 'Неизвестно';
    const sizes = ['Б', 'КБ', 'МБ', 'ГБ'];
    if (bytes === 0) return '0 Б';
    if (bytes < 0) return 'Неизвестно';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
}

function formatDate(date) {
    if (date === undefined || date === null || date === '') return 'Неизвестно';
    const dateObj = new Date(date);
    if (isNaN(dateObj.getTime())) return 'Неизвестно';
    return dateObj.toLocaleString('ru-RU');
}

