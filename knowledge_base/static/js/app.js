// Глобальные переменные
let allFiles = [];
let filteredFiles = [];
let activeFilters = {
    categories: new Set(),
    tags: new Set(),
    types: new Set()
};
let currentView = 'all';
let currentSearchQuery = '';
let currentPage = 1;
let itemsPerPage = 50;
let paginationInfo = null;

// API базовый URL
const API_BASE = '/api';

// Инициализация приложения
document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
});

async function initializeApp() {
    try {
        // Загружаем данные через API
        await loadFilesData();
        
        // Загружаем фильтры
        await loadFilters();
        
        // Настраиваем обработчики событий
        setupEventListeners();
        
        // Отображаем файлы
        await fetchAndDisplayFiles();
        
        document.getElementById('loading').style.display = 'none';
        
        // Проверяем параметр edit из URL
        const urlParams = new URLSearchParams(window.location.search);
        const editId = urlParams.get('edit');
        if (editId) {
            // Находим файл по ID
            const file = allFiles.find(f => f.id === editId);
            if (file) {
                // Загружаем полную информацию о файле
                try {
                    const response = await fetch(`${API_BASE}/file/${file.id}`);
                    if (response.ok) {
                        const fileData = await response.json();
                        openCreateModal(fileData);
                    } else {
                        openCreateModal(file);
                    }
                } catch (error) {
                    openCreateModal(file);
                }
                
                // Убираем параметр из URL
                const newUrl = window.location.pathname + (urlParams.get('return') ? '?return=' + encodeURIComponent(urlParams.get('return')) : '');
                window.history.replaceState({}, '', newUrl);
            }
        }
    } catch (error) {
        console.error('Ошибка инициализации:', error);
        document.getElementById('loading').innerHTML = 
            '<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><p>Ошибка загрузки данных. Проверьте подключение к серверу.</p></div>';
    }
}

async function loadFilesData() {
    try {
        const response = await fetch(`${API_BASE}/files`);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        allFiles = data.files || [];
        filteredFiles = [...allFiles];
        updateStats(data.stats);
    } catch (error) {
        console.error('Ошибка загрузки данных:', error);
        allFiles = [];
        filteredFiles = [];
        throw error;
    }
}

async function loadFilters() {
    try {
        // Передаем текущие фильтры в запрос для правильного подсчета доступных опций
        const params = new URLSearchParams();
        
        activeFilters.categories.forEach(cat => params.append('category', cat));
        activeFilters.tags.forEach(tag => params.append('tag', tag));
        activeFilters.types.forEach(type => params.append('type', type));
        if (currentSearchQuery) {
            params.append('search', currentSearchQuery);
        }
        
        const url = `${API_BASE}/filters${params.toString() ? '?' + params.toString() : ''}`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        initializeFilters(data);
    } catch (error) {
        console.error('Ошибка загрузки фильтров:', error);
    }
}

async function fetchAndDisplayFiles() {
    try {
        // Собираем параметры запроса
        const params = new URLSearchParams();
        
        // Поддержка множественных категорий
        activeFilters.categories.forEach(category => {
            params.append('category', category);
        });
        
        // Поддержка множественных тегов
        activeFilters.tags.forEach(tag => {
            params.append('tag', tag);
        });
        
        // Поддержка множественных типов
        activeFilters.types.forEach(type => {
            params.append('type', type);
        });
        
        if (currentSearchQuery) {
            params.append('search', currentSearchQuery);
        }
        
        // Добавляем параметры пагинации
        params.append('page', currentPage);
        params.append('limit', itemsPerPage);
        
        params.append('view', currentView);
        
        const response = await fetch(`${API_BASE}/files?${params.toString()}`);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        filteredFiles = data.files || [];
        paginationInfo = data.pagination || null;
        
        updateStats(data.stats);
        displayFiles();
        displayPagination();
    } catch (error) {
        console.error('Ошибка загрузки файлов:', error);
    }
}

function setupEventListeners() {
    // Поиск
    const searchInput = document.getElementById('searchInput');
    const searchBtn = document.getElementById('searchBtn');
    
    let searchTimeout;
    searchInput.addEventListener('input', () => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            handleSearch();
        }, 300); // Дебаунс 300мс
    });
    
    searchBtn.addEventListener('click', handleSearch);
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            clearTimeout(searchTimeout);
            handleSearch();
        }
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
    const clearFiltersBtn = document.getElementById('clearFilters');
    if (clearFiltersBtn) {
        clearFiltersBtn.addEventListener('click', clearFilters);
    }
    
    // Кнопка загрузки файла
    const uploadFileBtn = document.getElementById('uploadFileBtn');
    if (uploadFileBtn) {
        uploadFileBtn.addEventListener('click', openUploadModal);
    }
    
    // Кнопка добавления записи
    const addEntryBtn = document.getElementById('addEntryBtn');
    if (addEntryBtn) {
        addEntryBtn.addEventListener('click', openCreateModal);
    }
    
    // Форма загрузки файла
    const uploadForm = document.getElementById('uploadForm');
    if (uploadForm) {
        uploadForm.addEventListener('submit', handleUploadFile);
    }
    
    // Кнопка проверки файлов
    const checkFilesBtn = document.getElementById('checkFilesBtn');
    if (checkFilesBtn) {
        checkFilesBtn.addEventListener('click', handleCheckFiles);
    }
    
    const recheckFilesBtn = document.getElementById('recheckFilesBtn');
    if (recheckFilesBtn) {
        recheckFilesBtn.addEventListener('click', handleRecheckFiles);
    }
    
    // Кнопка перезагрузки сервера
    // Инициализация проверки статуса сервера
    updateServerStatus();
    // Обновляем статус каждые 5 секунд
    setInterval(updateServerStatus, 5000);
    
    // Форма создания записи
    const createForm = document.getElementById('createEntryForm');
    if (createForm) {
        createForm.addEventListener('submit', handleCreateEntry);
    }
    
    // Закрытие модальных окон по клику вне их
    const createModal = document.getElementById('createModal');
    if (createModal) {
        createModal.addEventListener('click', function(e) {
            if (e.target === createModal) {
                closeCreateModal();
            }
        });
    }
    
    const editCategoryModal = document.getElementById('editCategoryModal');
    if (editCategoryModal) {
        editCategoryModal.addEventListener('click', function(e) {
            if (e.target === editCategoryModal) {
                closeEditCategoryModal();
            }
        });
    }
    
    const editTagModal = document.getElementById('editTagModal');
    if (editTagModal) {
        editTagModal.addEventListener('click', function(e) {
            if (e.target === editTagModal) {
                closeEditTagModal();
            }
        });
    }
    
    // Модальное окно
    const modal = document.getElementById('fileModal');
    window.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.style.display = 'none';
        }
    });
}

async function handleSearch() {
    currentSearchQuery = document.getElementById('searchInput').value.trim();
    await fetchAndDisplayFiles();
}

function initializeFilters(filtersData) {
    // Фильтры убраны из sidebar, но логика фильтрации остается для работы через поиск
    // Элементы sidebar больше не существуют, поэтому пропускаем их инициализацию
}

function createFilterItem(label, count, filterType) {
    const item = document.createElement('div');
    item.className = 'filter-item';
    item.innerHTML = `
        <span>${escapeHtml(label)}</span>
        <span class="count">${count}</span>
    `;
    item.addEventListener('click', () => toggleFilter(filterType, label, item));
    return item;
}

function createTagFilter(tag, count) {
    const tagEl = document.createElement('span');
    tagEl.className = 'tag-filter';
    tagEl.textContent = `${escapeHtml(tag)} (${count})`;
    tagEl.addEventListener('click', () => toggleFilter('tags', tag, tagEl));
    return tagEl;
}

async function toggleFilter(filterType, value, element) {
    // Преобразуем тип фильтра в правильный ключ activeFilters
    let filterKey;
    if (filterType === 'category') {
        filterKey = 'categories';
    } else if (filterType === 'tags') {
        filterKey = 'tags';
    } else if (filterType === 'type') {
        filterKey = 'types';
    } else {
        console.error('Неизвестный тип фильтра:', filterType);
        return;
    }
    
    const filterSet = activeFilters[filterKey];
    
    if (!filterSet) {
        console.error('Фильтр не найден:', filterKey, activeFilters);
        return;
    }
    
    if (filterSet.has(value)) {
        filterSet.delete(value);
        element.classList.remove('active');
    } else {
        filterSet.add(value);
        element.classList.add('active');
    }
    
    // Перезагружаем фильтры чтобы обновить счетчики
    await loadFilters();
    await fetchAndDisplayFiles();
}

async function clearFilters() {
    activeFilters.categories.clear();
    activeFilters.tags.clear();
    activeFilters.types.clear();
    
    document.querySelectorAll('.filter-item, .tag-filter').forEach(el => {
        el.classList.remove('active');
    });
    
    document.getElementById('searchInput').value = '';
    currentSearchQuery = '';
    
    // Перезагружаем фильтры для обновления счетчиков
    await loadFilters();
    await fetchAndDisplayFiles();
}

async function handleViewChange() {
    const wikiContent = document.getElementById('wikiContent');
    const filesGrid = document.getElementById('filesGrid');
    const helpContent = document.getElementById('helpContent');
    
    switch (currentView) {
        case 'wiki':
            displayWiki();
            wikiContent.style.display = 'block';
            filesGrid.style.display = 'none';
            helpContent.style.display = 'none';
            break;
        case 'categories':
            displayByCategories();
            wikiContent.style.display = 'none';
            filesGrid.style.display = 'grid';
            helpContent.style.display = 'none';
            break;
        case 'tags':
            displayByTags();
            wikiContent.style.display = 'none';
            filesGrid.style.display = 'grid';
            helpContent.style.display = 'none';
            break;
        case 'help':
            displayHelp();
            wikiContent.style.display = 'none';
            filesGrid.style.display = 'none';
            helpContent.style.display = 'block';
            // Удаляем пагинацию на странице помощи
            const existingPagination = document.getElementById('pagination');
            if (existingPagination) {
                existingPagination.remove();
            }
            break;
        default:
            await fetchAndDisplayFiles();
            wikiContent.style.display = 'none';
            filesGrid.style.display = 'grid';
            helpContent.style.display = 'none';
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
        // Удаляем пагинацию, если файлов нет
        const existingPagination = document.getElementById('pagination');
        if (existingPagination) {
            existingPagination.remove();
        }
        return;
    }
    
    grid.innerHTML = filteredFiles.map(file => createFileCard(file)).join('');
    
    // Добавляем обработчики клика на карточки - открываем предпросмотр
    document.querySelectorAll('.file-card').forEach((card, index) => {
        card.addEventListener('click', () => {
            const file = filteredFiles[index];
            // Определяем расширение файла
            const fileExtension = (file.path || file.name || '').split('.').pop().toLowerCase();
            // Файлы .mus не открываем
            if (fileExtension === 'mus') {
                return;
            }
            // PDF файлы открываем в новой вкладке для просмотра
            if (fileExtension === 'pdf') {
                const downloadPath = encodeURIComponent(file.path);
                const downloadUrl = `/download/${downloadPath}${file.id ? `?file_id=${file.id}` : ''}`;
                const newWindow = window.open(downloadUrl, '_blank');
                if (!newWindow) {
                    window.location.href = downloadUrl;
                }
            } else {
                // Текстовые документы и таблицы открываем в предпросмотре
                const previewExtensions = ['docx', 'doc', 'txt', 'xlsx', 'xls', 'pptx', 'ppt', 'json', 'md'];
            if (previewExtensions.includes(fileExtension)) {
                // Открываем предпросмотр с file_id для кнопок управления
                openFilePreview(file.path, file.id);
            } else {
                // Для остальных файлов открываем как обычно
                openFile(file.path, true);
                }
            }
        });
    });
}

function createFileCard(file) {
    const icon = getFileIcon(file.type);
    const tags = (file.tags || []).map(tag => 
        `<span class="file-tag">${escapeHtml(tag)}</span>`
    ).join('');
    
    // Показываем фрагменты найденного текста, если есть совпадения в содержимом
    let contentMatches = '';
    if (file._searchMatches && file._searchMatches.length > 0) {
        contentMatches = `
            <div class="search-matches">
                <div class="search-matches-label"><i class="fas fa-search"></i> Найдено в содержимом:</div>
                ${file._searchMatches.map(match => {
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
            <div class="file-type">${escapeHtml(file.type || 'файл')} ${hasContentBadge}</div>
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
                            <button class="wiki-action-btn" onclick="openFilePreview('${file.path.replace(/\\/g, '/')}', '${file.id || ''}')">
                                <i class="fas fa-eye"></i> Предпросмотр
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
    const groupedByCategory = {};
    filteredFiles.forEach(file => {
        const category = file.category || 'Без категории';
        if (!groupedByCategory[category]) {
            groupedByCategory[category] = [];
        }
        groupedByCategory[category].push(file);
    });
    
    const grid = document.getElementById('filesGrid');
    
    // Отображаем список категорий с возможностью редактирования
    let html = '<div style="grid-column: 1/-1; margin-bottom: 20px;">';
    html += '<div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">';
    html += '<h2 style="margin: 0;"><i class="fas fa-folder"></i> Категории</h2>';
    html += '<button class="action-btn" onclick="openEditCategoryModal(null)" style="background-color: #28a745; color: white; padding: 8px 16px; border: none; border-radius: 5px; cursor: pointer;"><i class="fas fa-plus"></i> Добавить категорию</button>';
    html += '</div>';
    
    if (Object.keys(groupedByCategory).length === 0) {
        html += '<div class="empty-state"><i class="fas fa-inbox"></i><p>Нет категорий</p></div>';
    } else {
        html += '<div style="display: flex; flex-direction: column; gap: 10px;">';
    Object.keys(groupedByCategory).sort().forEach(category => {
        const files = groupedByCategory[category];
            const categoryId = 'category-' + category.replace(/[^a-zA-Z0-9]/g, '-');
        html += `
                <div class="category-item" style="background: white; border: 1px solid #ddd; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                    <div style="display: flex; justify-content: space-between; align-items: center; padding: 15px;">
                        <div style="flex: 1; display: flex; align-items: center; gap: 10px; cursor: pointer;" onclick="toggleCategoryFiles('${categoryId}')">
                            <i class="fas fa-folder" style="color: #3498db;"></i>
                            <span style="font-weight: bold; font-size: 16px;">${escapeHtml(category)}</span>
                            <span style="color: #7f8c8d; font-size: 14px;">(${files.length} ${files.length === 1 ? 'файл' : files.length < 5 ? 'файла' : 'файлов'})</span>
                            <i class="fas fa-chevron-down" id="${categoryId}-icon" style="margin-left: auto; transition: transform 0.3s;"></i>
                        </div>
                        <div style="display: flex; gap: 8px;">
                            <button onclick="event.stopPropagation(); openEditCategoryModal('${escapeHtml(category)}')" style="background-color: #3498db; color: white; padding: 6px 12px; border: none; border-radius: 4px; cursor: pointer; font-size: 12px;"><i class="fas fa-edit"></i> Редактировать</button>
                            <button onclick="event.stopPropagation(); deleteCategory('${escapeHtml(category)}')" style="background-color: #e74c3c; color: white; padding: 6px 12px; border: none; border-radius: 4px; cursor: pointer; font-size: 12px;"><i class="fas fa-trash"></i> Удалить</button>
                        </div>
                    </div>
                    <div id="${categoryId}-files" style="display: none; padding: 15px; border-top: 1px solid #eee; background-color: #f9f9f9;">
                        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 15px;" data-category="${escapeHtml(category)}">
                    ${files.map(file => createFileCard(file)).join('')}
                        </div>
                </div>
            </div>
        `;
    });
        html += '</div>';
    }
    html += '</div>';
    
    grid.innerHTML = html;
}

function displayByTags() {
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
    
    // Отображаем список тегов с возможностью редактирования
    let html = '<div style="grid-column: 1/-1; margin-bottom: 20px;">';
    html += '<div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">';
    html += '<h2 style="margin: 0;"><i class="fas fa-tags"></i> Теги</h2>';
    html += '<button class="action-btn" onclick="openEditTagModal(null)" style="background-color: #28a745; color: white; padding: 8px 16px; border: none; border-radius: 5px; cursor: pointer;"><i class="fas fa-plus"></i> Добавить тег</button>';
    html += '</div>';
    
    if (Object.keys(groupedByTag).length === 0) {
        html += '<div class="empty-state"><i class="fas fa-inbox"></i><p>Нет тегов</p></div>';
    } else {
        html += '<div style="display: flex; flex-direction: column; gap: 10px;">';
    Object.keys(groupedByTag).sort().forEach(tag => {
        const files = groupedByTag[tag];
            const tagId = 'tag-' + tag.replace(/[^a-zA-Z0-9]/g, '-');
        html += `
                <div class="tag-item" style="background: white; border: 1px solid #ddd; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                    <div style="display: flex; justify-content: space-between; align-items: center; padding: 15px;">
                        <div style="flex: 1; display: flex; align-items: center; gap: 10px; cursor: pointer;" onclick="toggleTagFiles('${tagId}')">
                            <i class="fas fa-tag" style="color: #9b59b6;"></i>
                            <span style="font-weight: bold; font-size: 16px;">${escapeHtml(tag)}</span>
                            <span style="color: #7f8c8d; font-size: 14px;">(${files.length} ${files.length === 1 ? 'файл' : files.length < 5 ? 'файла' : 'файлов'})</span>
                            <i class="fas fa-chevron-down" id="${tagId}-icon" style="margin-left: auto; transition: transform 0.3s;"></i>
                        </div>
                        <div style="display: flex; gap: 8px;">
                            <button onclick="event.stopPropagation(); openEditTagModal('${escapeHtml(tag)}')" style="background-color: #3498db; color: white; padding: 6px 12px; border: none; border-radius: 4px; cursor: pointer; font-size: 12px;"><i class="fas fa-edit"></i> Редактировать</button>
                            <button onclick="event.stopPropagation(); deleteTag('${escapeHtml(tag)}')" style="background-color: #e74c3c; color: white; padding: 6px 12px; border: none; border-radius: 4px; cursor: pointer; font-size: 12px;"><i class="fas fa-trash"></i> Удалить</button>
                        </div>
                    </div>
                    <div id="${tagId}-files" style="display: none; padding: 15px; border-top: 1px solid #eee; background-color: #f9f9f9;">
                        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 15px;" data-tag="${escapeHtml(tag)}">
                    ${files.map(file => createFileCard(file)).join('')}
                        </div>
                </div>
            </div>
        `;
    });
        html += '</div>';
    }
    html += '</div>';
    
    grid.innerHTML = html;
}

async function showFileDetails(file) {
    // Загружаем полную информацию о файле через API
    try {
        const response = await fetch(`${API_BASE}/file/${file.id}`);
        if (response.ok) {
            file = await response.json();
        }
    } catch (error) {
        console.error('Ошибка загрузки деталей файла:', error);
    }
    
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
        
        ${tags ? `
            <div class="modal-section">
                <h3><i class="fas fa-tags"></i> Теги</h3>
                <div class="file-tags">${tags}</div>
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
        
        <div class="modal-section">
            <h3><i class="fas fa-link"></i> Действия</h3>
            <button class="action-btn" onclick="openFile('${file.path.replace(/\\/g, '/')}', true);">
                <i class="fas fa-external-link-alt"></i> Открыть в новой вкладке
            </button>
            <button class="action-btn" onclick="openFile('${file.path.replace(/\\/g, '/')}', false); document.getElementById('fileModal').style.display='none';">
                <i class="fas fa-file"></i> Открыть здесь (можно вернуться назад)
            </button>
            <button class="action-btn" onclick="downloadFile('${file.path.replace(/\\/g, '/')}')" style="background-color: #27ae60;">
                <i class="fas fa-download"></i> Скачать оригинал
            </button>
            <button class="action-btn" onclick="downloadMdFile('${file.path.replace(/\\/g, '/')}')" style="background-color: #16a085;">
                <i class="fas fa-file-code"></i> Скачать MD версию
            </button>
            ${file.category ? `
                <button class="action-btn" onclick="filterByCategory('${file.category}')">
                    <i class="fas fa-filter"></i> Показать все файлы категории
                </button>
            ` : ''}
            <button class="action-btn" onclick="editEntry(${JSON.stringify(file).replace(/"/g, '&quot;').replace(/'/g, "&#39;")})" style="background-color: #f39c12;">
                <i class="fas fa-edit"></i> Редактировать
            </button>
            <button class="action-btn" onclick="deleteEntry('${file.id}', '${escapeHtml(file.name || 'файл').replace(/'/g, "&#39;")}')" style="background-color: #e74c3c;">
                <i class="fas fa-trash"></i> Удалить
            </button>
        </div>
    `;
    
    modal.style.display = 'block';
}

async function filterByTag(tag) {
    activeFilters.tags.clear();
    activeFilters.tags.add(tag);
    document.getElementById('searchInput').value = '';
    currentSearchQuery = '';
    document.querySelectorAll('.tag-filter').forEach(el => {
        if (el.textContent.includes(tag)) {
            el.classList.add('active');
        } else {
            el.classList.remove('active');
        }
    });
    await fetchAndDisplayFiles();
    document.getElementById('fileModal').style.display = 'none';
    document.querySelector('[data-view="all"]').click();
}

async function filterByCategory(category) {
    activeFilters.categories.clear();
    activeFilters.categories.add(category);
    document.getElementById('searchInput').value = '';
    currentSearchQuery = '';
    document.querySelectorAll('.filter-item').forEach(el => {
        if (el.textContent.includes(category)) {
            el.classList.add('active');
        } else {
            el.classList.remove('active');
        }
    });
    await fetchAndDisplayFiles();
    document.getElementById('fileModal').style.display = 'none';
    document.querySelector('[data-view="all"]').click();
}

function openFilePreview(path, fileId) {
    // Определяем расширение файла
    const fileExtension = path.split('.').pop().toLowerCase();
    
    // Файлы .mus не открываем
    if (fileExtension === 'mus') {
        return;
    }
    
    // Открываем предпросмотр файла с кнопками управления
    let normalizedPath = path;
    if (normalizedPath.startsWith('src_files/')) {
        normalizedPath = normalizedPath.substring(10);
    }
    
    // PowerPoint файлы отображаем как последовательность изображений
    if (fileExtension === 'pptx' || fileExtension === 'ppt') {
        const fileUrl = `/view-ppt/${normalizedPath}${fileId ? '?file_id=' + encodeURIComponent(fileId) : ''}`;
        window.location.href = fileUrl;
        return;
    }
    
    // Для Excel файлов используем специальный просмотр с SheetJS
    if (fileExtension === 'xlsx' || fileExtension === 'xls') {
        const fileUrl = `/view-xlsx/${normalizedPath}${fileId ? '?file_id=' + encodeURIComponent(fileId) : ''}`;
        window.location.href = fileUrl;
        return;
    }
    
    // Для остальных файлов используем обычный предпросмотр
    const fileUrl = `/view/${normalizedPath}${fileId ? '?file_id=' + encodeURIComponent(fileId) : ''}`;
    
    // Открываем в той же вкладке
    window.location.href = fileUrl;
}

// Функция для принудительного скачивания файла
async function downloadFileAsync(url, filename) {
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
    // Определяем расширение файла
    const fileExtension = path.split('.').pop().toLowerCase();
    
    // Файлы .mus не открываем
    if (fileExtension === 'mus') {
        return;
    }
    
    // Используем API endpoint для просмотра файлов
    // Путь может быть полным (src_files/...) или относительным
    let fileUrl;
    
    // Нормализуем путь
    let normalizedPath = path;
    if (normalizedPath.startsWith('src_files/')) {
        normalizedPath = normalizedPath.substring(10);
    }
    
    // PDF файлы открываем в новой вкладке для просмотра (не скачиваем)
    if (fileExtension === 'pdf') {
        // Находим файл в данных для получения правильного пути
        const file = typeof allFiles !== 'undefined' ? allFiles.find(f => f.path === path || f.path.replace(/\\/g, '/') === path.replace(/\\/g, '/')) : null;
        const downloadPath = encodeURIComponent(path);
        const downloadUrl = `/download/${downloadPath}${file && file.id ? `?file_id=${file.id}` : ''}`;
        // Открываем PDF в новой вкладке для просмотра
        const newWindow = window.open(downloadUrl, '_blank');
        if (!newWindow) {
            // Если всплывающее окно заблокировано, открываем в текущей вкладке
            window.location.href = downloadUrl;
        }
        return;
    }
    
    // Архивы сразу скачиваем
    const archiveExtensions = ['zip', 'rar', '7z', 'tar', 'gz', 'bz2'];
    if (archiveExtensions.includes(fileExtension)) {
        // Находим файл в данных для получения правильного имени
        const file = typeof allFiles !== 'undefined' ? allFiles.find(f => f.path === path || f.path.replace(/\\/g, '/') === path.replace(/\\/g, '/')) : null;
        const fileName = file ? (file.name || path.split('/').pop() || path.split('\\').pop()) : path.split('/').pop() || path.split('\\').pop();
        const downloadUrl = `/download/${encodeURIComponent(normalizedPath)}${file && file.id ? `?file_id=${file.id}` : ''}`;
        downloadFileAsync(downloadUrl, fileName);
        return;
    }
    
    // PowerPoint файлы уже конвертированы в .md, используем обычный просмотр
    // if (fileExtension === 'pptx' || fileExtension === 'ppt') {
    //     fileUrl = `/view-ppt/${normalizedPath}`;
    // }
    // Excel файлы уже конвертированы в .md, используем обычный просмотр
    // else if (fileExtension === 'xlsx' || fileExtension === 'xls') {
    //     fileUrl = `/view-xlsx/${normalizedPath}`;
    // }
    // Текстовые документы, которые открываем как MD
    else if (['docx', 'doc', 'txt', 'pdf', 'json', 'md'].includes(fileExtension)) {
        fileUrl = `/view/${normalizedPath}`;
    } else {
        // Для остальных файлов открываем как обычно
        fileUrl = `/files/${normalizedPath}`;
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

function downloadFile(path) {
    // Скачать оригинальный файл
    let fileUrl;
    let normalizedPath = path;
    
    if (path.startsWith('src_files/')) {
        normalizedPath = path.substring(10);
    }
    
    // Находим файл в данных для получения правильного имени
    const file = typeof allFiles !== 'undefined' ? allFiles.find(f => f.path === path || f.path.replace(/\\/g, '/') === path.replace(/\\/g, '/')) : null;
    const fileName = file ? (file.name || path.split('/').pop() || path.split('\\').pop()) : path.split('/').pop() || path.split('\\').pop();
    
    fileUrl = `/download/${encodeURIComponent(normalizedPath)}${file && file.id ? `?file_id=${file.id}` : ''}`;
    
    // Используем асинхронную функцию для принудительного скачивания
    downloadFileAsync(fileUrl, fileName);
}

function downloadMdFile(path) {
    // Скачать MD версию файла
    let fileUrl;
    
    if (path.startsWith('src_files/')) {
        fileUrl = `/download-md/${path.substring(10)}`;
    } else {
        fileUrl = `/download-md/${path}`;
    }
    
    // Открываем ссылку для скачивания
    window.location.href = fileUrl;
}

function updateStats(stats) {
    if (!stats) return;
    
    document.getElementById('fileCount').textContent = `${stats.total || 0} файлов`;
    document.getElementById('categoryCount').textContent = `${stats.categories || 0} категорий`;
    document.getElementById('tagCount').textContent = `${stats.tags || 0} тегов`;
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

// Функции для создания/редактирования записей
function openCreateModal(entry = null) {
    const modal = document.getElementById('createModal');
    const form = document.getElementById('createEntryForm');
    const title = document.getElementById('createModalTitle');
    
    if (!modal || !form) return;
    
    if (entry) {
        // Редактирование существующей записи
        title.textContent = 'Редактировать запись';
        
        // Разделяем имя файла на имя и расширение
        const entryName = entry.name || '';
        const lastDotIndex = entryName.lastIndexOf('.');
        const nameWithoutExt = lastDotIndex > 0 ? entryName.substring(0, lastDotIndex) : entryName;
        const extension = lastDotIndex > 0 ? entryName.substring(lastDotIndex + 1) : 'md';
        
        // Извлекаем путь относительно rdy_files
        let entryPath = entry.path || '';
        if (entryPath.startsWith('rdy_files/')) {
            entryPath = entryPath.substring(10); // Убираем 'rdy_files/'
            // Убираем имя файла из пути, оставляем только директорию
            const pathParts = entryPath.split('/');
            pathParts.pop(); // Убираем имя файла
            entryPath = pathParts.join('/');
        } else if (entryPath.startsWith('src_files/')) {
            entryPath = entryPath.substring(10);
            const pathParts = entryPath.split('/');
            pathParts.pop();
            entryPath = pathParts.join('/');
        }
        
        document.getElementById('entryName').value = nameWithoutExt;
        const extensionField = document.getElementById('entryExtension');
        if (extensionField) {
            extensionField.value = extension;
        }
        document.getElementById('entryPath').value = entryPath;
        document.getElementById('entryTitle').value = entry.title || '';
        document.getElementById('entryCategory').value = entry.category || '';
        document.getElementById('entryTags').value = (entry.tags || []).join(', ');
        document.getElementById('entryDescription').value = entry.description || '';
        document.getElementById('entryContent').value = entry.content || '';
        if (entry.id) {
        form.dataset.editId = entry.id;
        } else {
            // Если у записи нет ID, удаляем editId
            delete form.dataset.editId;
        }
    } else {
        // Создание новой записи
        title.textContent = 'Добавить новую запись';
        form.reset();
        // Устанавливаем расширение по умолчанию
        const extensionField = document.getElementById('entryExtension');
        if (extensionField) {
            extensionField.value = 'md';
        }
        // Явно удаляем editId, если он был установлен
        if (form.dataset.editId) {
        delete form.dataset.editId;
        }
    }
    
    modal.style.display = 'block';
}

function closeCreateModal() {
    const modal = document.getElementById('createModal');
    if (modal) {
        modal.style.display = 'none';
        const form = document.getElementById('createEntryForm');
        if (form) {
            form.reset();
            delete form.dataset.editId;
        }
    }
}

function editEntry(file) {
    // Закрываем модальное окно просмотра
    const fileModal = document.getElementById('fileModal');
    if (fileModal) {
        fileModal.style.display = 'none';
    }
    // Открываем модальное окно редактирования
    openCreateModal(file);
}

async function deleteEntry(fileId, fileName) {
    if (!confirm(`Вы уверены, что хотите удалить запись "${fileName}"?\n\nЭто действие нельзя отменить.`)) {
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/delete/${fileId}`, {
            method: 'DELETE'
        });
        
        const result = await response.json();
        
        if (!response.ok) {
            alert('Ошибка: ' + (result.error || 'Неизвестная ошибка'));
            return;
        }
        
        alert(result.message || 'Запись успешно удалена');
        
        // Закрываем модальное окно
        const fileModal = document.getElementById('fileModal');
        if (fileModal) {
            fileModal.style.display = 'none';
        }
        
        // Перезагружаем данные
        await loadFilesData();
        await loadFilters();
        await fetchAndDisplayFiles();
        
    } catch (error) {
        console.error('Ошибка при удалении записи:', error);
        alert('Ошибка при удалении записи: ' + error.message);
    }
}

async function handleCreateEntry(e) {
    e.preventDefault();
    
    const form = e.target;
    const formData = new FormData(form);
    
    // Формируем полное имя файла из имени и расширения
    const fileName = formData.get('name');
    const extension = formData.get('extension') || 'md';
    const fullFileName = `${fileName}.${extension}`;
    
    // Формируем путь - по умолчанию в rdy_files
    let filePath = formData.get('path') || '';
    if (filePath) {
        // Если указан путь, добавляем имя файла
        filePath = filePath.replace(/^\/+|\/+$/g, ''); // Убираем начальные и конечные слэши
        filePath = `rdy_files/${filePath}/${fullFileName}`;
    } else {
        // Если путь не указан, создаем в корне rdy_files
        filePath = `rdy_files/${fullFileName}`;
    }
    
    const entryData = {
        name: fullFileName,
        path: filePath,
        title: formData.get('title') || fileName,
        category: formData.get('category') || undefined,
        tags: formData.get('tags') ? formData.get('tags').split(',').map(t => t.trim()).filter(t => t) : undefined,
        description: formData.get('description') || undefined,
        content: formData.get('content') || undefined
    };
    
    // Удаляем undefined и пустые значения
    Object.keys(entryData).forEach(key => {
        if (entryData[key] === undefined || entryData[key] === '') {
            delete entryData[key];
        }
    });
    
    try {
        const editId = form.dataset.editId;
        console.log('handleCreateEntry: editId =', editId, 'type:', typeof editId);
        
        let response;
        
        // Строгая проверка: editId должен быть непустой строкой
        if (editId && editId !== 'undefined' && editId !== 'null' && editId.trim() !== '') {
            // Обновление существующей записи
            console.log('handleCreateEntry: Обновление записи с ID:', editId);
            response = await fetch(`${API_BASE}/update/${encodeURIComponent(editId)}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(entryData)
            });
        } else {
            // Создание новой записи
            console.log('handleCreateEntry: Создание новой записи');
            response = await fetch(`${API_BASE}/create`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(entryData)
            });
        }
        
        const result = await response.json();
        
        if (!response.ok) {
            alert('Ошибка: ' + (result.error || 'Неизвестная ошибка'));
            return;
        }
        
        // Успешно создано/обновлено
        alert(result.message || 'Запись успешно сохранена');
        
        // Проверяем параметр return из URL для возврата на страницу предпросмотра
        const urlParams = new URLSearchParams(window.location.search);
        const returnUrl = urlParams.get('return');
        
        closeCreateModal();
        
        if (returnUrl && editId) {
            // Возвращаемся на страницу предпросмотра
            window.location.href = returnUrl;
        } else {
            // Перезагружаем данные
            await loadFilesData();
            await loadFilters();
            await fetchAndDisplayFiles();
        }
        
    } catch (error) {
        console.error('Ошибка при сохранении записи:', error);
        alert('Ошибка при сохранении записи: ' + error.message);
    }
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

async function handleCheckFiles() {
    const btn = document.getElementById('checkFilesBtn');
    const originalText = btn.innerHTML;
    
    try {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Проверка...';
        
        const response = await fetch('/api/check-files', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        // Проверяем тип контента
        const contentType = response.headers.get('content-type');
        let result;
        
        if (contentType && contentType.includes('application/json')) {
            result = await response.json();
        } else {
            // Если сервер вернул HTML вместо JSON, значит произошла ошибка
            const text = await response.text();
            result = {
                success: false,
                error: 'Сервер вернул некорректный ответ. Проверьте логи сервера.'
            };
        }
        
        if (result.success) {
            alert(`Файлы проверены и конвертированы. Обработано файлов: ${result.converted_count || 0}`);
            // Перезагружаем данные
            await loadFilesData();
            await fetchAndDisplayFiles();
        } else {
            alert('Ошибка при проверке файлов: ' + (result.error || result.message || 'Неизвестная ошибка'));
        }
    } catch (error) {
        // Обрабатываем ошибки парсинга JSON и другие ошибки
        let errorMessage = 'Ошибка при проверке файлов';
        
        if (error.message.includes('JSON') || error.message.includes('<!doctype')) {
            errorMessage += ':\nСервер вернул некорректный ответ.\n\n';
        } else {
            errorMessage += ': ' + error.message + '\n\n';
        }
        
        errorMessage += 'Проверьте логи сервера или попробуйте позже.';
        alert(errorMessage);
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
}

async function handleRecheckFiles() {
    if (!confirm('Перепроверить все файлы?\n\nЭто удалит все конвертированные файлы из rdy_files и пересоздаст их заново.\n\nФайлы, созданные пользователем, НЕ будут удалены.')) {
        return;
    }
    
    const btn = document.getElementById('recheckFilesBtn');
        const originalText = btn.innerHTML;
        
        try {
            btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Перепроверка...';
            
        const response = await fetch('/api/recheck-files', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                }
            });
            
            const contentType = response.headers.get('content-type');
            let result;
            
            if (contentType && contentType.includes('application/json')) {
                result = await response.json();
            } else {
                const text = await response.text();
                result = {
                    success: false,
                error: 'Сервер вернул некорректный ответ. Проверьте логи сервера.'
                };
            }
            
            if (result.success) {
            alert(`Перепроверка завершена.\n\nУдалено файлов: ${result.deleted_count || 0}\nКонвертировано файлов: ${result.converted_count || 0}\nОбработано файлов: ${result.processed_count || 0}`);
            await loadFilesData();
            await fetchAndDisplayFiles();
        } else {
            alert('Ошибка при перепроверке файлов: ' + (result.error || result.message || 'Неизвестная ошибка'));
            }
        } catch (error) {
        let errorMessage = 'Ошибка при перепроверке файлов';
            
            if (error.message.includes('JSON') || error.message.includes('<!doctype')) {
            errorMessage += ':\nСервер вернул некорректный ответ.\n\n';
            } else {
                errorMessage += ': ' + error.message + '\n\n';
            }
            
        errorMessage += 'Проверьте логи сервера или попробуйте позже.';
            alert(errorMessage);
        } finally {
            btn.disabled = false;
            btn.innerHTML = originalText;
        }
    }

async function updateServerStatus() {
    const statusIndicator = document.getElementById('statusIndicator');
    const statusText = document.getElementById('statusText');
    
    if (!statusIndicator || !statusText) {
        return;
    }
    
    try {
        const response = await fetch('/api/status', {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        if (response.ok) {
            const result = await response.json();
            
            if (result.status === 'online') {
                statusIndicator.style.color = '#2ecc71'; // Зеленый
                statusText.textContent = `Сервер работает (${result.uptimeString || 'онлайн'})`;
            } else {
                statusIndicator.style.color = '#e74c3c'; // Красный
                statusText.textContent = 'Сервер недоступен';
            }
        } else {
            statusIndicator.style.color = '#e74c3c'; // Красный
            statusText.textContent = 'Ошибка подключения';
        }
    } catch (error) {
        statusIndicator.style.color = '#e74c3c'; // Красный
        statusText.textContent = 'Ошибка подключения';
    }
}

// Функции для работы с категориями
function openEditCategoryModal(oldName) {
    const modal = document.getElementById('editCategoryModal');
    const form = document.getElementById('editCategoryForm');
    const oldNameInput = document.getElementById('categoryOldName');
    const newNameInput = document.getElementById('categoryNewName');
    const mergeSelect = document.getElementById('categoryMergeTo');
    const title = document.getElementById('editCategoryModalTitle');
    
    if (oldName) {
        title.textContent = 'Редактировать категорию';
        oldNameInput.value = oldName;
        newNameInput.value = oldName;
        oldNameInput.style.display = 'block';
        mergeSelect.style.display = 'block';
    } else {
        title.textContent = 'Добавить категорию';
        oldNameInput.value = '';
        newNameInput.value = '';
        oldNameInput.style.display = 'none';
        mergeSelect.style.display = 'none';
    }
    
    // Заполняем список категорий для объединения
    const categories = new Set();
    allFiles.forEach(file => {
        if (file.category && file.category !== oldName) {
            categories.add(file.category);
        }
    });
    mergeSelect.innerHTML = '<option value="">Не объединять</option>';
    Array.from(categories).sort().forEach(cat => {
        mergeSelect.innerHTML += `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`;
    });
    
    modal.style.display = 'block';
    form.onsubmit = async (e) => {
        e.preventDefault();
        await handleCategoryEdit(oldName, newNameInput.value, mergeSelect.value);
    };
}

function closeEditCategoryModal() {
    document.getElementById('editCategoryModal').style.display = 'none';
}

async function handleCategoryEdit(oldName, newName, mergeTo) {
    try {
        const response = await fetch('/api/category/edit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ oldName, newName, mergeTo })
        });
        
        const result = await response.json();
        if (result.success) {
            alert(result.message || 'Категория успешно обновлена');
            closeEditCategoryModal();
            await loadFilesData();
            await fetchAndDisplayFiles();
            if (currentView === 'categories') {
                displayByCategories();
            }
        } else {
            alert('Ошибка: ' + (result.error || result.message || 'Неизвестная ошибка'));
        }
    } catch (error) {
        alert('Ошибка при обновлении категории: ' + error.message);
    }
}

async function deleteCategory(categoryName) {
    if (!confirm(`Удалить категорию "${categoryName}"?\n\nВсе файлы с этой категорией будут перемещены в "Без категории".`)) {
        return;
    }
    
    try {
        const response = await fetch('/api/category/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: categoryName })
        });
        
        const result = await response.json();
        if (result.success) {
            alert(result.message || 'Категория успешно удалена');
            await loadFilesData();
            await fetchAndDisplayFiles();
            if (currentView === 'categories') {
                displayByCategories();
            }
        } else {
            alert('Ошибка: ' + (result.error || result.message || 'Неизвестная ошибка'));
        }
    } catch (error) {
        alert('Ошибка при удалении категории: ' + error.message);
    }
}

// Функции для работы с тегами
function openEditTagModal(oldName) {
    const modal = document.getElementById('editTagModal');
    const form = document.getElementById('editTagForm');
    const oldNameInput = document.getElementById('tagOldName');
    const newNameInput = document.getElementById('tagNewName');
    const mergeSelect = document.getElementById('tagMergeTo');
    const title = document.getElementById('editTagModalTitle');
    
    if (oldName) {
        title.textContent = 'Редактировать тег';
        oldNameInput.value = oldName;
        newNameInput.value = oldName;
        oldNameInput.style.display = 'block';
        mergeSelect.style.display = 'block';
    } else {
        title.textContent = 'Добавить тег';
        oldNameInput.value = '';
        newNameInput.value = '';
        oldNameInput.style.display = 'none';
        mergeSelect.style.display = 'none';
    }
    
    // Заполняем список тегов для объединения
    const tags = new Set();
    allFiles.forEach(file => {
        if (file.tags && Array.isArray(file.tags)) {
            file.tags.forEach(tag => {
                if (tag && tag !== oldName) {
                    tags.add(tag);
                }
            });
        }
    });
    mergeSelect.innerHTML = '<option value="">Не объединять</option>';
    Array.from(tags).sort().forEach(tag => {
        mergeSelect.innerHTML += `<option value="${escapeHtml(tag)}">${escapeHtml(tag)}</option>`;
    });
    
    modal.style.display = 'block';
    form.onsubmit = async (e) => {
        e.preventDefault();
        await handleTagEdit(oldName, newNameInput.value, mergeSelect.value);
    };
}

function closeEditTagModal() {
    document.getElementById('editTagModal').style.display = 'none';
}

async function handleTagEdit(oldName, newName, mergeTo) {
    try {
        const response = await fetch('/api/tag/edit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ oldName, newName, mergeTo })
        });
        
        const result = await response.json();
        if (result.success) {
            alert(result.message || 'Тег успешно обновлен');
            closeEditTagModal();
            await loadFilesData();
            await fetchAndDisplayFiles();
            if (currentView === 'tags') {
                displayByTags();
            }
        } else {
            alert('Ошибка: ' + (result.error || result.message || 'Неизвестная ошибка'));
        }
    } catch (error) {
        alert('Ошибка при обновлении тега: ' + error.message);
    }
}

async function deleteTag(tagName) {
    if (!confirm(`Удалить тег "${tagName}"?\n\nТег будет удален из всех файлов.`)) {
        return;
    }
    
    try {
        const response = await fetch('/api/tag/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: tagName })
        });
        
        const result = await response.json();
        if (result.success) {
            alert(result.message || 'Тег успешно удален');
            await loadFilesData();
            await fetchAndDisplayFiles();
            if (currentView === 'tags') {
                displayByTags();
            }
        } else {
            alert('Ошибка: ' + (result.error || result.message || 'Неизвестная ошибка'));
        }
    } catch (error) {
        alert('Ошибка при удалении тега: ' + error.message);
    }
}

// Функции для раскрытия/сворачивания списков файлов
function toggleCategoryFiles(categoryId) {
    const filesDiv = document.getElementById(categoryId + '-files');
    const icon = document.getElementById(categoryId + '-icon');
    
    if (!filesDiv || !icon) return;
    
    if (filesDiv.style.display === 'none' || !filesDiv.style.display) {
        filesDiv.style.display = 'block';
        icon.style.transform = 'rotate(180deg)';
        icon.classList.remove('fa-chevron-down');
        icon.classList.add('fa-chevron-up');
        
        // Добавляем обработчики кликов для файлов
        setTimeout(() => {
            const container = filesDiv.querySelector('[data-category]');
            if (container) {
                const category = container.dataset.category;
                const files = allFiles.filter(f => (f.category || 'Без категории') === category);
                const cards = container.querySelectorAll('.file-card');
                cards.forEach((card, index) => {
                    if (files[index]) {
                        const file = files[index];
                        // Удаляем старый обработчик, если есть
                        const newCard = card.cloneNode(true);
                        card.parentNode.replaceChild(newCard, card);
                        
                        newCard.addEventListener('click', () => {
                            const fileExtension = (file.path || file.name || '').split('.').pop().toLowerCase();
                            const previewExtensions = ['docx', 'doc', 'txt', 'xlsx', 'xls', 'pptx', 'ppt', 'json', 'md'];
                            
                            if (fileExtension === 'pdf') {
                                const downloadPath = encodeURIComponent(file.path);
                                const downloadUrl = `/download/${downloadPath}${file.id ? `?file_id=${file.id}` : ''}`;
                                const newWindow = window.open(downloadUrl, '_blank');
                                if (!newWindow) {
                                    window.location.href = downloadUrl;
                                }
                            } else if (previewExtensions.includes(fileExtension)) {
                                openFilePreview(file.path, file.id);
                            } else {
                                openFile(file.path, true);
                            }
                        });
                    }
                });
            }
        }, 100);
    } else {
        filesDiv.style.display = 'none';
        icon.style.transform = 'rotate(0deg)';
        icon.classList.remove('fa-chevron-up');
        icon.classList.add('fa-chevron-down');
    }
}

function toggleTagFiles(tagId) {
    const filesDiv = document.getElementById(tagId + '-files');
    const icon = document.getElementById(tagId + '-icon');
    
    if (!filesDiv || !icon) return;
    
    if (filesDiv.style.display === 'none' || !filesDiv.style.display) {
        filesDiv.style.display = 'block';
        icon.style.transform = 'rotate(180deg)';
        icon.classList.remove('fa-chevron-down');
        icon.classList.add('fa-chevron-up');
        
        // Добавляем обработчики кликов для файлов
        setTimeout(() => {
            const container = filesDiv.querySelector('[data-tag]');
            if (container) {
                const tag = container.dataset.tag;
                const files = allFiles.filter(f => f.tags && Array.isArray(f.tags) && f.tags.includes(tag));
                const cards = container.querySelectorAll('.file-card');
                cards.forEach((card, index) => {
                    if (files[index]) {
                        const file = files[index];
                        // Удаляем старый обработчик, если есть
                        const newCard = card.cloneNode(true);
                        card.parentNode.replaceChild(newCard, card);
                        
                        newCard.addEventListener('click', () => {
                            const fileExtension = (file.path || file.name || '').split('.').pop().toLowerCase();
                            const previewExtensions = ['docx', 'doc', 'txt', 'xlsx', 'xls', 'pptx', 'ppt', 'json', 'md'];
                            
                            if (fileExtension === 'pdf') {
                                const downloadPath = encodeURIComponent(file.path);
                                const downloadUrl = `/download/${downloadPath}${file.id ? `?file_id=${file.id}` : ''}`;
                                const newWindow = window.open(downloadUrl, '_blank');
                                if (!newWindow) {
                                    window.location.href = downloadUrl;
                                }
                            } else if (previewExtensions.includes(fileExtension)) {
                                openFilePreview(file.path, file.id);
                            } else {
                                openFile(file.path, true);
                            }
                        });
                    }
                });
            }
        }, 100);
    } else {
        filesDiv.style.display = 'none';
        icon.style.transform = 'rotate(0deg)';
        icon.classList.remove('fa-chevron-up');
        icon.classList.add('fa-chevron-down');
    }
}

// Функции для загрузки файлов
function openUploadModal() {
    const modal = document.getElementById('uploadModal');
    const form = document.getElementById('uploadForm');
    const categorySelect = document.getElementById('uploadCategory');
    
    if (!modal || !form || !categorySelect) return;
    
    // Заполняем список категорий
    const categories = new Set();
    allFiles.forEach(file => {
        if (file.category) {
            categories.add(file.category);
        }
    });
    categorySelect.innerHTML = '<option value="">Автоматически</option>';
    Array.from(categories).sort().forEach(cat => {
        categorySelect.innerHTML += `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`;
    });
    
    form.reset();
    modal.style.display = 'block';
}

function closeUploadModal() {
    const modal = document.getElementById('uploadModal');
    if (modal) {
        modal.style.display = 'none';
    }
}

async function handleUploadFile(e) {
    e.preventDefault();
    
    const form = document.getElementById('uploadForm');
    if (!form) return;
    
    const formData = new FormData(form);
    
    try {
        const response = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('Файл успешно загружен');
            closeUploadModal();
            await loadFilesData();
            await fetchAndDisplayFiles();
        } else {
            alert('Ошибка: ' + (result.error || result.message || 'Неизвестная ошибка'));
        }
    } catch (error) {
        alert('Ошибка при загрузке файла: ' + error.message);
        console.error('Upload error:', error);
    }
}

// Функции для пагинации
function displayPagination() {
    // Не показываем пагинацию на странице помощи
    if (currentView === 'help') {
        const existingPagination = document.getElementById('pagination');
        if (existingPagination) {
            existingPagination.remove();
        }
        return;
    }
    
    if (!paginationInfo || paginationInfo.totalPages <= 1) {
        // Удаляем пагинацию, если она есть
        const existingPagination = document.getElementById('pagination');
        if (existingPagination) {
            existingPagination.remove();
        }
        return;
    }
    
    const grid = document.getElementById('filesGrid');
    if (!grid) return;
    
    let paginationHtml = '<div id="pagination" style="grid-column: 1/-1; display: flex; justify-content: center; align-items: center; gap: 10px; margin-top: 20px; padding: 20px;">';
    
    // Кнопка "Предыдущая"
    if (paginationInfo.hasPrev) {
        paginationHtml += `<button onclick="goToPage(${paginationInfo.page - 1})" style="padding: 8px 16px; border: 1px solid #ddd; background: white; border-radius: 4px; cursor: pointer;"><i class="fas fa-chevron-left"></i> Предыдущая</button>`;
    } else {
        paginationHtml += `<button disabled style="padding: 8px 16px; border: 1px solid #ddd; background: #f5f5f5; border-radius: 4px; color: #999; cursor: not-allowed;"><i class="fas fa-chevron-left"></i> Предыдущая</button>`;
    }
    
    // Номера страниц
    paginationHtml += `<span style="padding: 0 10px;">Страница ${paginationInfo.page} из ${paginationInfo.totalPages} (всего: ${paginationInfo.total})</span>`;
    
    // Кнопка "Следующая"
    if (paginationInfo.hasNext) {
        paginationHtml += `<button onclick="goToPage(${paginationInfo.page + 1})" style="padding: 8px 16px; border: 1px solid #ddd; background: white; border-radius: 4px; cursor: pointer;">Следующая <i class="fas fa-chevron-right"></i></button>`;
    } else {
        paginationHtml += `<button disabled style="padding: 8px 16px; border: 1px solid #ddd; background: #f5f5f5; border-radius: 4px; color: #999; cursor: not-allowed;">Следующая <i class="fas fa-chevron-right"></i></button>`;
    }
    
    paginationHtml += '</div>';
    
    // Удаляем старую пагинацию, если есть
    const existingPagination = document.getElementById('pagination');
    if (existingPagination) {
        existingPagination.remove();
    }
    
    // Добавляем пагинацию после grid
    grid.insertAdjacentHTML('afterend', paginationHtml);
}

async function goToPage(page) {
    currentPage = page;
    await fetchAndDisplayFiles();
    // Прокручиваем вверх
    window.scrollTo({ top: 0, behavior: 'smooth' });
}
// Функция отображения страницы помощи
function displayHelp() {
    const helpContent = document.getElementById('helpContent');
    if (!helpContent) return;
    
    helpContent.innerHTML = `
        <div style="max-width: 1000px; margin: 0 auto; padding: 20px;">
            <h1 style="color: #2c3e50; margin-bottom: 30px; border-bottom: 3px solid #3498db; padding-bottom: 15px;">
                <i class="fas fa-question-circle"></i> Справка по использованию системы
            </h1>
            
            <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 30px;">
                <h2 style="color: #2c3e50; margin-top: 0;"><i class="fas fa-info-circle"></i> О системе</h2>
                <p style="line-height: 1.6; color: #555;">
                    База знаний - это система управления документами, которая позволяет автоматически индексировать, 
                    систематизировать и искать файлы различных форматов. Система поддерживает полнотекстовый поиск, 
                    автоматическую категоризацию и тегирование документов.
                </p>
            </div>
            
            <div style="margin-bottom: 30px;">
                <h2 style="color: #2c3e50; border-left: 4px solid #3498db; padding-left: 15px;">
                    <i class="fas fa-th"></i> Разделы системы
                </h2>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;"><i class="fas fa-th"></i> Все файлы</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Просмотр всех файлов в виде карточек. Каждая карточка содержит название файла, категорию, теги и описание. 
                        Клик по карточке открывает файл для просмотра.
                    </p>
                </div>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;"><i class="fas fa-book-open"></i> Вики</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Структурированный просмотр файлов, сгруппированных по категориям. Каждая статья содержит заголовок, 
                        описание, теги и превью содержимого. Удобно для изучения материалов по темам.
                    </p>
                </div>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;"><i class="fas fa-folder"></i> Категории</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Управление категориями файлов. Клик по категории раскрывает список всех файлов в этой категории. 
                        Доступны функции:
                    </p>
                    <ul style="line-height: 1.8; color: #555; margin-left: 20px;">
                        <li><strong>Добавить категорию</strong> - создание новой категории</li>
                        <li><strong>Редактировать</strong> - переименование или объединение категорий</li>
                        <li><strong>Удалить</strong> - удаление категории (файлы перемещаются в "Без категории")</li>
                    </ul>
                </div>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;"><i class="fas fa-tags"></i> Теги</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Управление тегами файлов. Клик по тегу раскрывает список всех файлов с этим тегом. 
                        Доступны функции:
                    </p>
                    <ul style="line-height: 1.8; color: #555; margin-left: 20px;">
                        <li><strong>Добавить тег</strong> - создание нового тега</li>
                        <li><strong>Редактировать</strong> - переименование или объединение тегов</li>
                        <li><strong>Удалить</strong> - удаление тега из всех файлов</li>
                    </ul>
                </div>
            </div>
            
            <div style="margin-bottom: 30px;">
                <h2 style="color: #2c3e50; border-left: 4px solid #e74c3c; padding-left: 15px;">
                    <i class="fas fa-search"></i> Поиск и фильтрация
                </h2>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;">Полнотекстовый поиск</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Введите запрос в поле поиска в верхней части страницы. Поиск работает по:
                    </p>
                    <ul style="line-height: 1.8; color: #555; margin-left: 20px;">
                        <li>Названиям файлов</li>
                        <li>Метаданным (категории, теги, описания)</li>
                        <li><strong>Содержимому документов</strong> (текст внутри PDF, DOCX, TXT, MD файлов)</li>
                    </ul>
                    <p style="line-height: 1.6; color: #555; margin-top: 10px;">
                        Найденные фрагменты подсвечиваются в результатах поиска.
                    </p>
                </div>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;">Фильтры</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Используйте фильтры в боковой панели для уточнения результатов:
                    </p>
                    <ul style="line-height: 1.8; color: #555; margin-left: 20px;">
                        <li><strong>Категории</strong> - фильтрация по категориям (можно выбрать несколько)</li>
                        <li><strong>Теги</strong> - фильтрация по тегам (можно выбрать несколько)</li>
                        <li><strong>Типы файлов</strong> - фильтрация по расширениям файлов</li>
                    </ul>
                    <p style="line-height: 1.6; color: #555; margin-top: 10px;">
                        Фильтры можно комбинировать. Для сброса всех фильтров используйте кнопку "Сбросить фильтры".
                    </p>
                </div>
            </div>
            
            <div style="margin-bottom: 30px;">
                <h2 style="color: #2c3e50; border-left: 4px solid #28a745; padding-left: 15px;">
                    <i class="fas fa-plus-circle"></i> Добавление контента
                </h2>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;"><i class="fas fa-upload"></i> Загрузка файла</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Нажмите кнопку "Загрузить файл" в навигации. В форме загрузки:
                    </p>
                    <ol style="line-height: 1.8; color: #555; margin-left: 20px;">
                        <li>Выберите файл (максимальный размер: 50MB)</li>
                        <li>Укажите заголовок (необязательно)</li>
                        <li>Выберите категорию или оставьте "Автоматически"</li>
                        <li>Добавьте теги через запятую (необязательно)</li>
                        <li>Добавьте описание (необязательно)</li>
                        <li>Укажите путь для сохранения (необязательно, по умолчанию: user_created/)</li>
                        <li>Нажмите "Загрузить"</li>
                    </ol>
                    <p style="line-height: 1.6; color: #555; margin-top: 10px;">
                        <strong>Поддерживаемые форматы:</strong> PDF, DOCX, DOC, TXT, MD, XLSX, XLS, PPTX, PPT, JSON, 
                        JS, PY, Java, C++, C, H, HTML, CSS, XML, CSV и другие текстовые форматы.
                    </p>
                </div>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;"><i class="fas fa-file-alt"></i> Создание текстовой записи</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Нажмите кнопку "Добавить запись" в навигации. В форме создания:
                    </p>
                    <ol style="line-height: 1.8; color: #555; margin-left: 20px;">
                        <li>Введите название файла (без расширения)</li>
                        <li>Укажите расширение файла (по умолчанию: md)</li>
                        <li>Укажите путь (необязательно, по умолчанию: rdy_files/user_created/)</li>
                        <li>Заполните заголовок, категорию, теги, описание (необязательно)</li>
                        <li>Введите содержимое файла или оставьте пустым</li>
                        <li>Нажмите "Сохранить"</li>
                    </ol>
                    <p style="line-height: 1.6; color: #555; margin-top: 10px;">
                        <strong>Совет:</strong> Название файла можно взять из первой строки содержимого, а расширение указать отдельно.
                    </p>
                </div>
            </div>
            
            <div style="margin-bottom: 30px;">
                <h2 style="color: #2c3e50; border-left: 4px solid #9b59b6; padding-left: 15px;">
                    <i class="fas fa-eye"></i> Просмотр файлов
                </h2>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;">Поддерживаемые форматы</h3>
                    <ul style="line-height: 1.8; color: #555; margin-left: 20px;">
                        <li><strong>Markdown (MD)</strong> - просмотр с подсветкой синтаксиса, возможность редактирования</li>
                        <li><strong>Excel (XLSX, XLS)</strong> - просмотр таблиц с адресами ячеек (A1, B2 и т.д.), возможность копирования данных</li>
                        <li><strong>PowerPoint (PPTX, PPT)</strong> - просмотр по слайдам</li>
                        <li><strong>PDF</strong> - просмотр в новой вкладке браузера</li>
                        <li><strong>Word, TXT</strong> - просмотр с форматированием</li>
                        <li><strong>Архивы (ZIP, RAR)</strong> - только скачивание</li>
                    </ul>
                </div>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;">Редактирование файлов</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Для Markdown файлов доступна функция редактирования:
                    </p>
                    <ol style="line-height: 1.8; color: #555; margin-left: 20px;">
                        <li>Откройте файл для просмотра</li>
                        <li>Нажмите кнопку "Редактировать"</li>
                        <li>Внесите изменения в текстовом редакторе</li>
                        <li>Нажмите "Сохранить"</li>
                    </ol>
                </div>
            </div>
            
            <div style="margin-bottom: 30px;">
                <h2 style="color: #2c3e50; border-left: 4px solid #f39c12; padding-left: 15px;">
                    <i class="fas fa-cog"></i> Управление данными
                </h2>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;"><i class="fas fa-sync-alt"></i> Проверить файлы</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Сканирует папку <code>src_files</code> на наличие новых файлов, конвертирует их в Markdown 
                        и обновляет базу данных. Используйте после добавления новых файлов в исходную папку.
                    </p>
                </div>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;"><i class="fas fa-redo-alt"></i> Перепроверить файлы</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Полная переиндексация всех файлов. Удаляет конвертированные файлы, которые больше не существуют 
                        в исходной папке. <strong>Внимание:</strong> Файлы, созданные пользователем через интерфейс, 
                        не удаляются при перепроверке.
                    </p>
                </div>
            </div>
            
            <div style="margin-bottom: 30px;">
                <h2 style="color: #2c3e50; border-left: 4px solid #e67e22; padding-left: 15px;">
                    <i class="fas fa-lightbulb"></i> Советы и рекомендации
                </h2>
                
                <div style="background: #fff3cd; padding: 15px; border-radius: 8px; border-left: 4px solid #ffc107; margin-top: 20px;">
                    <h4 style="margin-top: 0; color: #856404;"><i class="fas fa-lightbulb"></i> Эффективный поиск</h4>
                    <ul style="line-height: 1.8; color: #856404; margin-left: 20px;">
                        <li>Используйте несколько ключевых слов для более точного поиска</li>
                        <li>Комбинируйте поиск с фильтрами для сужения результатов</li>
                        <li>Поиск работает по содержимому, поэтому можно искать по фразам из документов</li>
                    </ul>
                </div>
                
                <div style="background: #d1ecf1; padding: 15px; border-radius: 8px; border-left: 4px solid #0c5460; margin-top: 20px;">
                    <h4 style="margin-top: 0; color: #0c5460;"><i class="fas fa-tags"></i> Организация файлов</h4>
                    <ul style="line-height: 1.8; color: #0c5460; margin-left: 20px;">
                        <li>Используйте категории для группировки файлов по темам</li>
                        <li>Добавляйте несколько тегов к каждому файлу для гибкой категоризации</li>
                        <li>Заполняйте описания - они помогают в поиске</li>
                        <li>Регулярно проверяйте и обновляйте категории и теги</li>
                    </ul>
                </div>
                
                <div style="background: #d4edda; padding: 15px; border-radius: 8px; border-left: 4px solid #155724; margin-top: 20px;">
                    <h4 style="margin-top: 0; color: #155724;"><i class="fas fa-shield-alt"></i> Безопасность данных</h4>
                    <ul style="line-height: 1.8; color: #155724; margin-left: 20px;">
                        <li>Файлы, созданные через интерфейс, защищены от автоматического удаления</li>
                        <li>Все данные хранятся локально в SQLite базе данных</li>
                        <li>Регулярно делайте резервные копии папки <code>data</code></li>
                    </ul>
                </div>
            </div>
            
            <div style="margin-bottom: 30px;">
                <h2 style="color: #2c3e50; border-left: 4px solid #3498db; padding-left: 15px;">
                    <i class="fas fa-question-circle"></i> Часто задаваемые вопросы
                </h2>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;">Как добавить файл в систему?</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Есть два способа: загрузить файл через кнопку "Загрузить файл" или поместить файл в папку 
                        <code>src_files</code> и нажать "Проверить файлы".
                    </p>
                </div>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;">Почему файл не отображается?</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Убедитесь, что файл имеет расширение. Файлы без расширений не индексируются. 
                        Также проверьте, что файл находится в папке <code>src_files</code> и нажмите "Проверить файлы".
                    </p>
                </div>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;">Как работает поиск по содержимому?</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Система автоматически извлекает текст из PDF, DOCX, XLSX, TXT и других текстовых форматов. 
                        Этот текст индексируется и используется для полнотекстового поиска.
                    </p>
                </div>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;">Можно ли редактировать файлы?</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Да, для Markdown файлов доступно редактирование прямо в браузере. Откройте файл и нажмите 
                        кнопку "Редактировать".
                    </p>
                </div>
                
                <div style="margin-top: 20px;">
                    <h3 style="color: #34495e;">Что делать, если файл не открывается?</h3>
                    <p style="line-height: 1.6; color: #555;">
                        Некоторые форматы (например, архивы, бинарные файлы) не поддерживают просмотр в браузере. 
                        Используйте кнопку "Скачать" для загрузки таких файлов.
                    </p>
                </div>
            </div>
            
            <div style="background: #e8f4f8; padding: 20px; border-radius: 8px; margin-top: 30px; border: 2px solid #3498db;">
                <h3 style="color: #2c3e50; margin-top: 0;">
                    <i class="fas fa-info-circle"></i> Дополнительная информация
                </h3>
                <p style="line-height: 1.6; color: #555; margin-bottom: 0;">
                    Для получения дополнительной информации о технических деталях, API и настройке системы 
                    см. файл <code>README.md</code> в корне проекта.
                </p>
            </div>
        </div>
    `;
}

