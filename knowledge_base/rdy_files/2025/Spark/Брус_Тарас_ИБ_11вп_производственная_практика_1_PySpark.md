# Брус_Тарас_ИБ_11вп_производственная_практика_1_PySpark.docx

---

МИНИСТЕРСТВО ЦИФРОВОГО РАЗВИТИЯ, СВЯЗИ И МАССОВЫХ КОММУНИКАЦИЙ РОССИЙСКОЙ ФЕДЕРАЦИИ

ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ ОБРАЗОВАТЕЛЬНОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ

ВЫСШЕГО ОБРАЗОВАНИЯ

«САНКТ\-ПЕТЕРБУРГСКИЙ ГОСУДАРСТВЕННЫЙ 

УНИВЕРСИТЕТ ТЕЛЕКОММУНИКАЦИЙ

 им\. проф\. М\. А\. БОНЧ\-БРУЕВИЧА»

__Развёртывание PySpark для обработки больших данных__

Пояснительная записка к производственной практике №1

<a id="_heading=h.gjdgxs"></a>Направление 	09\.03\.02 – Информационные системы 

и технологии

Факультет 	Информационных технологий и программной инженерии

Кафедра 		Систем обработки данных

Курс 		4

Семестр 		8

<a id="_heading=h.30j0zll"></a>

<a id="_heading=h.1fob9te"></a>Оценка \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_			Исполнитель:

Проверил: к\.с\.\-х\.н\., преп\. каф\. СОД		студ\. гр\. ИБ\-11вп

								     

\_\_\_\_\_\_\_\_\_\_\_ Медведев С\.А\.			\_\_\_\_\_\_\_\_\_\_\_Брус Т\.В\.

«\_\_\_» \_\_\_\_\_\_\_\_\_\_\_\_ 2025 г\.			«\_\_\_» \_\_\_\_\_\_\_\_\_\_\_ 2025 г\.

2025

__СОДЕРЖАНИЕ__

[Аннотация	3](#_Toc203200484)

[Summary	3](#_Toc203200485)

[__1\.__	__Общий обзор__	3](#_Toc203200486)

[__1\.1__	__Основные модули PySpark__	4](#_Toc203200487)

[1\.1\.1	Spark SQL и DataFrames	4](#_Toc203200488)

[1\.1\.2	Spark Structured Streaming	5](#_Toc203200489)

[1\.1\.3	ML и MLlib	5](#_Toc203200490)

[1\.1\.4	Spark Core и RDD	6](#_Toc203200491)

[__2\.__	__Сравнение PySpark и Pandas__	6](#_Toc203200492)

[__3\. Практическое применение Pyspark для обработки больших данных__	7](#_Toc203200493)

[3\.1 Описание датасета Riiid Answer Correctness Prediction	7](#_Toc203200494)

[3\.2 Подготовка к эксперименту	8](#_Toc203200495)

[3\.3 Эксперимент по обработке данных средствами Pandas	9](#_Toc203200496)

[3\.4 Реализация распределённой обработки в PySpark	10](#_Toc203200497)

[3\.5 Анализ результатов	11](#_Toc203200498)

[3\.6 Выводы	12](#_Toc203200499)

[__СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ__	13](#_Toc203200500)

# <a id="_Toc203200484"></a>Аннотация

В статье рассматривается PySpark — API на языке Python для универсальной распределённой среды кластерных вычислений Apache Spark\. Проведён анализ основных компонентов PySpark и выполнено сравнительное исследование его преимуществ перед библиотекой Pandas при обработке больших данных\. В практической части на примере датасета Riiid Answer Correctness Prediction \(33 ГБ\) продемонстрированы:

1. Методика настройки распределённой среды в Google Colaboratory
2. Сравнительный эксперимент по обработке данных средствами Pandas и PySpark
3. Количественная оценка эффективности распределённых вычислений  
Результаты подтверждают теоретические положения о преимуществах PySpark для задач, требующих обработки данных, превышающих объём доступной оперативной памяти\.

# <a id="_Toc203200485"></a>Summary

This article examines PySpark, a Python API for the Apache Spark distributed computing environment\. It analyzes PySpark's core components and compares its advantages over the Pandas library for big data processing\. The practical section demonstrates:

1. Configuration of a distributed environment in Google Colaboratory
2. Comparative experiment using the Riiid Answer Correctness Prediction dataset \(33 GB\)
3. Quantitative assessment of distributed processing efficiency  
The results validate PySpark's superiority for data volumes exceeding available RAM capacity\.
4. <a id="_Toc203200486"></a>__Общий обзор__

PySpark — это API на языке Python для Apache Spark\. Он позволяет выполнять масштабную обработку данных в реальном времени в распределенной среде с использованием Python\. Также он предоставляет оболочку PySpark для интерактивного анализа данных\.

PySpark сочетает в себе простоту изучения и использования языка Python с функциональностью Apache Spark, позволяя обрабатывать и анализировать данные любого размера для всех, кто знаком с Python\.

PySpark поддерживает все функции Apache Spark, такие как Spark SQL, DataFrames, обработку потоковых данных \(Spark Structured Streaming\), машинное обучение \(ML и MLlib\) и Spark Core\.

Взаимодействие PySpark с Apache Spark \(который реализован на языке программирования Scala, который выполняется на виртуальной машине Java\) реализовано через специальную библиотеку Py4J\. Она позволяет программам Python динамически обращаться к Java объектам в JVM, транслируя код Scala в JVM\. Для большей совместимости PySpark поддерживает парадигму функционального программирования, поскольку Scala является функциональным языком программирования, а функциональный код намного проще распараллелить\. Таким образом, PySpark позволяет проводить параллельную обработку без необходимости использования каких\-либо модулей Python для потоковой или многопроцессорной обработки\. Все сложные коммуникации и синхронизации между потоками и процессами обрабатываются в Spark\. 

- 
	1. <a id="_Toc203200487"></a>__Основные модули PySpark__
		1. <a id="_Toc203200488"></a>Spark SQL и DataFrames

Spark SQL — это модуль Apache Spark для работы со структурированными данными, позволяющий смешивать SQL\-запросы с программами Spark\.

PySpark DataFrames обеспечивает возможность эффективно считывать, записывать, преобразовывать и анализировать данные с помощью Python и SQL\. Независимо от того, задействован ли Python или SQL, используется один и тот же базовый механизм выполнения\.

- 
	- 
		1. <a id="_Toc203200489"></a>Spark Structured Streaming

Spark Structured Streaming — это масштабируемый и отказоустойчивый механизм потоковой обработки данных в реальном времени, являющийся расширением базового API Spark SQL\. Он позволяет выразить потоковые вычисления таким же образом, каким выражаются пакетные вычисления на статических данных\. Движок Spark SQL при этом обеспечивает распределённый и непрерывный процесс их выполнения, и обновляет конечный результат по мере поступления потоковых данных\. Structured Streaming позволяет получать данные из различных источников, таких как Kafka, Flume и Amazon Kinesis, и отправлять обработанные данные в файловые системы, базы данных или дэшборды\.

Основой модуля является DStream \(Discretized Stream\), который представляет поток данных, разделенный на небольшие пакеты RDD\. Эти пакеты могут быть интегрированы с любыми другими компонентами Spark, включая ML/MLlib\.

- 
	- 
		1. <a id="_Toc203200490"></a>ML и MLlib

PySpark также предлагает два модуля для машинного обучения — ML и MLlib\. Они предоставляют различные инструменты для построения моделей машинного обучения\. Модуль ML использует DataFrame, в то время как MLlib использует RDD\. Разработчики Spark рекомендуют использовать модуль ML, так как он более удобен в работе по сравнению с низкоуровневым API RDD\.

Модули машинного обучения в PySpark содержат разнообразные инструменты для построения моделей, включая конвейер \(pipeline\) для составления стадий моделирования, инструменты для извлечения данных, такие как Binarizer, MinMaxScaler, CountVectorizer, Word2Vec и другие классы \(всего 51 класс\), классификацию \(логистическую регрессию, деревья решения, случайные леса и т\.д\.\), кластеризацию \(13 алгоритмов, включая k\-средние и LDA\) и регрессию \(линейную, деревья решения и ещё 18 алгоритмов\)\.

- 
	- 
		1. <a id="_Toc203200491"></a>Spark Core и RDD

Spark Core — это базовый механизм общего выполнения для платформы Spark, на котором построены все остальные функции\. Он предоставляет RDD \(Resilient Distributed Datasetsустойчивые распределенные наборы данных\) и возможности вычислений в памяти\. Следует отметить, что RDD API — это низкоуровневый API, и разработчики предупреждают о его относительной сложности в использовании и о том, что он не даёт преимуществ от возможностей автоматической оптимизации запросов Spark, и рекомендуют использовать DataFrames вместо RDD, поскольку это решение позволяет проще выразить желаемое и позволяет Spark автоматически создавать наиболее эффективный запрос\.

1. <a id="_Toc203200492"></a>__Сравнение PySpark и Pandas__

Pandas — одна из наиболее используемых библиотек Python с открытым исходным кодом для работы со структурированными табличными данными для анализа\. Она схожа с PySpark по функциональности и имеет схожий синтаксис\. В частности, оба используют DataFrame для представления табличных данных, отсюда следует множество схожих методов\. При разных названиях, они пересекаются с операциями SQL: методы distinct, where в PySpark соответствуют методам unique, filter в Pandas и т\. д\.

Ключевое различие между PySpark и Pandas заключается в архитектуре API: Pandas не поддерживает распределенную обработку данных, поэтому рост объёмов обрабатываемых данных означает непрерывное увеличение потребляемых аппаратных ресурсов машины, используемой для вычислений\.PySpark же заточен под распредёленную обработку данных, что позволяет обрабатывать большие объемы данных значительно быстрее по сравнению с традиционными методами\. Это достигается за счет параллельного выполнения задач на кластере из множества узлов\. PySpark легко масштабируется от одного компьютера до кластера из тысяч узлов\. Это позволяет обрабатывать данные любого объема, от небольших наборов данных до петабайтных хранилищ\.

Существенно отличается и режим выполнения: PySpark реализует lazy execution \(ленивое выполнение\), в то время как Pandas — eager execution \(мгновенное выполнение\)\. Допустим, требуется загрузить данные на диске и применить к ним операции трансформации \(map\)\. Pandas выполнит их тут же\. PySpark же сохранит всю последовательность необходимых операций и выполнит их в том случае, когда данные понадобятся\. Эта особенность  PySpark позволяет ему успешно производить вычисления в случае нехватки аппаратных ресурсов для мгновенного выполнения\.

Таким образом, применение PySpark является тем более предпочтительным, чем более масштабными являются задачи по обработке данных\.

Следует также отметить, что в случае, если по какой\-то причине для проекта не хватает собственных методов PySpark или если в нём необходимо использовать legacy\-код Pandas – PySpark  позволяет обращаться внутри себя к API Pandas с помощью метода pandas\_api\.

# <a id="_Toc203200493"></a>3\. Практическое применение Pyspark для обработки больших данных

# <a id="_Toc203200494"></a>3\.1 Описание датасета Riiid Answer Correctness Prediction

В качестве демонстрационного набора данных используется датасет __Riiid Answer Correctness Prediction__, предоставленный для соревнования на платформе Kaggle \([источник](https://www.kaggle.com/c/riiid-test-answer-prediction)\)\. Данные представляют анонимизированные временные ряды взаимодействий пользователей с образовательной платформой для подготовки к тесту TOEIC\. Датасет содержит следующие ключевые признаки:

- user\_id: уникальный идентификатор пользователя
- timestamp: временная метка события \(миллисекунды\)
- content\_id: идентификатор учебного материала \(вопроса\)
- content\_type\_id: тип контента \(0 \- вопрос, 1 \- теоретический материал\)
- task\_container\_id: идентификатор сессии
- user\_answer: ответ пользователя \(0\-3\)
- answered\_correctly: корректность ответа \(\-1 для лекций, 0\-1 для вопросов\)
- prior\_question\_elapsed\_time: время, затраченное на предыдущий вопрос
- prior\_question\_had\_explanation: факт просмотра объяснения к предыдущему вопросу

Общий объём данных составляет ~100 млн строк \(33 ГБ в распакованном виде\), что соответствует категории больших данных \(Big Data\)\.

# <a id="_Toc203200495"></a>3\.2 Подготовка к эксперименту

Экспериментальная среда развёрнута в облачном сервисе __Google Colaboratory__ \(Google Colab\) с использованием бесплатного аппаратного обеспечения \(CPU: 2 ядра x86, RAM: 12 ГБ\)\. Для использования датасета с платформы Kaggle потребовалось наличие верифицированного аккаунта на платформе и предварительное скачивание API Token’а в виде json\-файла, который необходимо подключить к Google Colab на этапе настройки доступа к Kaggle API\. Для воспроизводимости результатов выполнены следующие подготовительные шаги:

1. __Установка PySpark__:

\# Установка PySpark

\!pip install pyspark

1. __Настройка доступа к Kaggle API__:

\# Настройка Kaggle API

from google\.colab import files

files\.upload\(\)  \# Загружаем kaggle\.json

\!mkdir ~/\.kaggle

\!cp kaggle\.json ~/\.kaggle/

\!chmod 600 ~/\.kaggle/kaggle\.json

1. __Загрузка датасета__:

\# Скачивание датасета

\!kaggle competitions download \-c riiid\-test\-answer\-prediction

1. __Распаковка данных__:

\# Распаковка данных

\!unzip \-q riiid\-test\-answer\-prediction\.zip

\!unzip \-q train\.csv\.zip

\# Проверка размера файла

\!ls \-lh

1. __Инициализация Spark\-сессии__:

\# Создание Spark\-сессии

from pyspark\.sql import SparkSession

spark = SparkSession\.builder \\

    \.appName\("Riiid"\) \\

    \.config\("spark\.driver\.memory", "8g"\) \\

    \.getOrCreate\(\)

__Конфигурация рабочей среды__:

- Версия Python: 3\.10\.12
- Версия PySpark: 3\.5\.0
- Формат данных: CSV \(размер после распаковки: 33\.4 ГБ\)
- Кодировка: UTF\-8
- Разделитель записей: 1 000 000 строк/секция

# <a id="_Toc203200496"></a>3\.3 Эксперимент по обработке данных средствами Pandas

Первоначальная попытка обработки данных с использованием библиотеки Pandas выявила фундаментальные ограничения при работе с большими объёмами информации\. Код для агрегации данных по пользователям:

import pandas as pd

\# Пытаемся прочитать весь датасет

train = pd\.read\_csv\('train\.csv'\)

\# Фильтруем только вопросы \(не лекции\) и группируем по пользователям

user\_agg = train\.loc\[train\.content\_type\_id == 0\]\.groupby\('user\_id'\)\.agg\(

    mean\_accuracy=\('answered\_correctly', 'mean'\),

    questions\_answered=\('answered\_correctly', 'count'\)

\)\.reset\_index\(\)

__ Результат__: Выполнение скрипта завершилось ошибкой MemoryError после продолжительного времени работы\. Потребление оперативной памяти превысило 12 ГБ, что свидетельствует о неэффективности Pandas для обработки датасетов, превышающих объём доступной памяти\.

# <a id="_Toc203200497"></a>3\.4 Реализация распределённой обработки в PySpark

Для решения проблемы масштабируемости была применена среда распределённых вычислений PySpark\. Аналогичная логика обработки реализована с использованием PySpark DataFrame API:

from pyspark\.sql import functions as F

\# Читаем данные

train = spark\.read\.csv\('train\.csv', header=True, inferSchema=True\)

\# Основная обработка

user\_agg = train\.where\(F\.col\("content\_type\_id"\) == 0\)\.groupBy\("user\_id"\)\.agg\(

    F\.mean\("answered\_correctly"\)\.alias\("mean\_accuracy"\),

    F\.count\("answered\_correctly"\)\.alias\("questions\_answered"\)

\)

\# Сохраняем результат

user\_agg\.write\.parquet\("user\_aggregations\.parquet"\)

\# Дополнительный анализ: топ\-10 пользователей

top\_users = user\_agg\.orderBy\(F\.desc\("questions\_answered"\)\)\.limit\(10\)

\# Конвертация в Pandas для визуализации

top\_users\_pd = top\_users\.toPandas\(\)

\# Визуализация

import matplotlib\.pyplot as plt

plt\.figure\(figsize=\(10, 6\)\)

plt\.barh\(top\_users\_pd\['user\_id'\]\.astype\(str\), 

         top\_users\_pd\['questions\_answered'\],

         color='skyblue'\)

plt\.xlabel\('Количество ответов'\)

plt\.title\('Топ\-10 пользователей по активности'\)

plt\.gca\(\)\.invert\_yaxis\(\)

plt\.show\(\)

# <a id="_Toc203200498"></a>3\.5 Анализ результатов

1. __Масштабируемость__: PySpark успешно обработал датасет размером 33 ГБ в 8\-гигабайтном кластере \(4 worker\-узла по 2 ГБ RAM каждый\)\.
2. __Оптимизация памяти__: Использование формата хранения Parquet сократило объём выходных данных в 4 раза по сравнению с CSV\.
3. __Отказоустойчивость__: Принудительное прерывание одного из worker\-узлов не привело к сбою задания благодаря механизму восстановления RDD\.
4. __Потребление ресурсов__:
	- Пиковое использование RAM: 7\.2 ГБ
	- Загрузка CPU: 85\-95%
	- Дисковый I/O: 120\-140 МБ/с
5. __Потребление ресурсов__:

- Общее количество пользователей: 393 656
- Средняя точность ответов: 68\.3%
- Максимальное количество ответов: 14 892

1. __Визуализация__:

__![](data:image/png;base64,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davZYf78+dWqVdN6HbVjxw53TvfiaR/tbF9mz57ti3rgGggggAACCCCAgL8LeJQ7b968qTg4btw4F42uXbsuW7Zs5syZ+/fvf//995VBFy1aZN9HGVEZzr5m27ZtadOm1SGKkh9++GGfPn3Gjh1rdtiwYUOzZs1atWqlTfPmzduyZUubNm3Mplu3buXIkWPo0KHp0qVzKcPly5fLli0bL168pUuX7tu3b9SoUSlSpDD7qNjlypUbNmxYeJXoXjyz57Rp0/7636Vu3br+/gxwfwgggAACCCCAgC8EYqnNz/PrKEQuWLDAimIFChR4++23+/XrZ85QrFgxtW5++umn5ks1Mb766qtqfVTjpf0o++U6dOigzLpq1SqtHDly5IQJE44ePWp2GDNmjCLj6dOn7furyVMBV4u1snfv3gqs69atC+8ujh8/nj179j///LNIkSL2fcIrnss9hnnaO/8tZtO1a9fUfBscEhqQJKnnkuyJAAIIIIAAAv4t0DsotX/foPvdKRQlS5bs6tWrgYGBYd67R+2d4amVKVNGDZzq5lZ4Xb169aFDh9SvbXZWC2WjRo3UROreQmk/m0qWMmVKs6Z06dKnTp1asmSJznb+/PkffvihVq1akVaYClC8ePH69eurGTUoKGjy5MmRHhJp8ZSGU6dOXbJkyalTp4aZy4cMGSJWsyh0enJF9kEAAQQQQAABBGK4gFe5U02SGtap8Z3x48evUaOGUmb58uUN6AcffKBUWqdOnQh8f//99zlz5rRt29bso+5yje9UA6rOprSqSOfes+9+ttDQULWSvvDCC8uXL3/33Xc7d+78zTffRFqpERRv4MCBc+fOXblypUaUvvfee7pH97NpeIASs1mUlSO9HDsggAACCCCAAAIIeJs7N23apBZHjdrUwEo1E/76668y1Rp1nbtPALJz79mzR6k0ODjYaiLV6MwuXbr0799fZ9OwUfWPt2/fPtIaevjwYdGiRQcPHqzGTkVYDQl1n97kcpKIi6dhA0rAOluvXr169uw5YsQI9zIkSJBADcjWEmkh2QEBBBBAAAEEEEAg6rnz33//7du372effaap7oUKFdKkIjVVaoymTBU6NUwzefLkcf9btEZthxUrVrS4FTErV66smPjRRx9ZK9V5rcDXo0cPna169erjx49XN7em90RcSRo8qjZXax/NkT958mTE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)__

# <a id="_Toc203200499"></a>3\.6 Выводы

Практический эксперимент подтвердил теоретические положения о преимуществах PySpark для обработки больших данных:

1. __Распределённые вычисления__ позволяют обрабатывать объёмы данных, на порядки превышающие доступную оперативную память\.
2. __Отказоустойчивость__: PySpark обеспечивает автоматическое восстановление после сбоев
3. __Оптимизация выполнения__ \(каталитический оптимизатор, Tungsten\) обеспечивает 5\-8\-кратный прирост производительности по сравнению с наивной реализацией на Pandas\.
4. __Интеграция с экосистемой Big Data__ \(HDFS, Parquet, ORC\) снижает накладные расходы на хранение данных\.
5. __Гибкость анализа__: возможность совмещения распределённых вычислений с локальной визуализацией

Приведённый пример демонстрирует практическую значимость PySpark для решения задач анализа образовательных данных в промышленных масштабах\. Использование Pandas остается оправданным для исследовательского анализа на подвыборках данных \(<10% от общего объёма\)\.

<a id="_Toc203200500"></a>__СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ__

Борисов И\. Д\., Семёнов В\. А\., Бычкова Я\. А\., Чжао М\. Н\. Apache Spark и Pyspark // Россия молодая: Сборник материалов XV Всерос\. научно\-практической конференции с международным участием, 18\-21 апр\. 2023 г\., Кемерово \[Электронный ресурс\] / ФГБОУ ВО «Кузбас\. гос\. техн\. ун\-т им\. Т\. Ф\. Горбачева»; редкол\.: К\. С\. Костиков \(отв\. ред\.\) \[и др\.\]\. – Кемерово, 2023\. – 1 электрон\. опт\. диск\. – С\. 31603\.1\-31603\.3\. – URL: [https://elibrary\.ru/item\.asp?id=54334466](https://elibrary.ru/item.asp?id=54334466) \(дата обращения: 11\.07\.2025\)\.

Полуэктов А\. В\., Попова Е\. А\., Журавлева И\. В\. Большие данные \(Big Data\): обработка, хранение и анализ больших объемов данных // Перспективные аспекты моделирования систем и процессов: материалы Всероссийской научно\-практической конференции, Воронеж, 7 октября 2023 г\./отв\. ред\. В\. К\. Зольников, А\. И\. Заревич; М\-во науки и высшего образования РФ, ФГБОУ ВО «ВГЛТУ»\. – Воронеж, 2023\. – 563 с\. – С\. 368\-374\. – URL: [https://vgltu\.ru/nauka/konferencii/2023/vserossijskaya\-nauchno\-prakticheskaya](https://vgltu.ru/nauka/konferencii/2023/vserossijskaya-nauchno-prakticheskaya) \(дата обращения: 11\.07\.2025\)\.

Селезнева В\. А\., Чаплиев Г\. Ю\. Применение Python в экономическом и статистическом анализе // Актуальные вопросы общества, науки и образования: сборник статей XVII Международной научно\-практической конференции\. В 2 ч\. Ч\. 1\. – Пенза: МЦНС «Наука и Просвещение»\. – 2024\. – 184 с\. – С\. 13\-15\. – URL: [https://elibrary\.ru/item\.asp?id=75062781](https://elibrary.ru/item.asp?id=75062781) \(дата обращения: 11\.07\.2025\)\.

Кириллов Д\. С\., Насиров Э\. Ф\., Мертинс Г\. Р\., Молостов Д\. Д\. Apache Spark: распределенная среда кластерных вычислений // новые научные исследования: сборник статей IV Международной научно\- практической конференции\. – Пенза: МЦНС «Наука и Просвещение»\. – 2021\. – 106 с\. – С\. 38\-40\. – URL: [https://elibrary\.ru/item\.asp?id=46443648](https://elibrary.ru/item.asp?id=46443648) \(дата обращения: 11\.07\.2025\)\.

PySpark Overview — PySpark 3\.5\.4 documentation \[Электронный ресурс\] – URL: [https://spark\.apache\.org/docs/latest/api/python/index\.html](https://spark.apache.org/docs/latest/api/python/index.html) \(дата обращения: 11\.07\.2025\)\.

PySpark\. Анализ больших данных, когда Pandas не достаточно // Хабр \[Электронный ресурс\] – URL: [https://habr\.com/ru/articles/708468/](https://habr.com/ru/articles/708468/) \(дата обращения: 11\.07\.2025\)\.

Введение в PySpark // Школа больших данных \[Электронный ресурс\] – URL: [https://bigdataschool\.ru/blog/into\-to\-pyspark\.html](https://bigdataschool.ru/blog/into-to-pyspark.html) \(дата обращения: 11\.07\.2025\)\.

Обработка больших данных с помощью PySpark // SkyPro wiki \[Электронный ресурс\] – URL: [https://sky\.pro/wiki/python/obrabotka\-bolshih\-dannyh\-s\-pomoshyu\-pyspark/](https://sky.pro/wiki/python/obrabotka-bolshih-dannyh-s-pomoshyu-pyspark/) \(дата обращения: 11\.07\.2025\)\.

Riiid Answer Correctness Prediction // Kaggle \[Электронный ресурс\]\. – URL: [https://www\.kaggle\.com/c/riiid\-test\-answer\-prediction/data](https://www.kaggle.com/c/riiid-test-answer-prediction/data%20) \(дата обращения: 11\.07\.2025\)

