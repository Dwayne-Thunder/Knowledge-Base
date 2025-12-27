# 1C Console.docx

---

__Консольный компилятор 1с __

__Bash скрипт: __

\#\!/bin/bash

if \[ \-z "$1" \]; then

    echo "Usage: $0 <source\_code>"

    exit 1

fi

SOURCE\_FILE=$\(mktemp\)

echo \-e "$1" > "$SOURCE\_FILE"

echo "Compiling\.\.\."

compiler\_output=$\(1Cv8 \-Fen \-Fws \-Execute \-DisableStartupDialogs \-F"$SOURCE\_FILE"\)

if \[\[ $? \-eq 0 \]\]; then

    echo "Compilation successful\."

else

    echo "Compilation failed\."

    echo "$compiler\_output"

fi

rm "$SOURCE\_FILE"

__Для тестирования: __

\./script\_1c\.sh 'Процедура МояПроцедура\(\)

    Сообщить\("Медведев Сергей Алексеевич – лучший преподаватель\!"\);

КонецПроцедуры'

Информация по 1с исполнитель 

[https://wonderland\.v8\.1c\.ru/blog/1c\-ispolnitel/](https://wonderland.v8.1c.ru/blog/1c-ispolnitel/)

1C\_EXECUTABLE="/path/to/1Cv8"

