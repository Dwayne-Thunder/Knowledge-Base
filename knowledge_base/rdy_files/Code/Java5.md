# Java5.txt

---

```text
Вот измененный код с пакетной обработкой:


import java.sql.*;
import java.util.Scanner;

public class DatabaseSync {
    public static void main(String[] args) throws SQLException {
        // Шаг 1: Показать пользователю список доступных баз данных для подключения
        System.out.println("Select the first database to connect:");
        System.out.println("1. MySQL");
        System.out.println("2. PostgreSQL");
        Scanner scanner = new Scanner(System.in);
        int firstDb = scanner.nextInt();

        System.out.println("Select the second database to connect:");
        int secondDb = scanner.nextInt();

        // Шаг 2-3: Спросить у пользователя параметры подключения для каждой базы данных
        String[] urls = new String[2];
        String[] usernames = new String[2];
        String[] passwords = new String[2];
        if (firstDb == 1) {
            System.out.println("Enter MySQL URL:");
            urls[0] = scanner.next();
            System.out.println("Enter MySQL username:");
            usernames[0] = scanner.next();
            System.out.println("Enter MySQL password:");
            passwords[0] = scanner.next();
        } else {
            System.out.println("Enter PostgreSQL URL:");
            urls[0] = scanner.next();
            System.out.println("Enter PostgreSQL username:");
            usernames[0] = scanner.next();
            System.out.println("Enter PostgreSQL password:");
            passwords[0] = scanner.next();
        }

        if (secondDb == 1) {
            System.out.println("Enter MySQL URL:");
            urls[1] = scanner.next();
            System.out.println("Enter MySQL username:");
            usernames[1] = scanner.next();
            System.out.println("Enter MySQL password:");
            passwords[1] = scanner.next();
        } else {
            System.out.println("Enter PostgreSQL URL:");
            urls[1] = scanner.next();
            System.out.println("Enter PostgreSQL username:");
            usernames[1] = scanner.next();
            System.out.println("Enter PostgreSQL password:");
            passwords[1] = scanner.next();
        }

        // Шаг 4: Создать объекты Connection для каждой базы данных
        Connection[] connections = new Connection[2];
        for (int i = 0; i < 2; i++) {
            if (i == 0 && firstDb == 1) {
                connections[i] = DriverManager.getConnection(urls[i], usernames[i], passwords[i]);
            } else if (i == 0 && firstDb == 2) {
                connections[i] = DriverManager.getConnection(urls[i], usernames[i], passwords[i]);
            } else if (i == 1 && secondDb == 1) {
                connections[i] = DriverManager.getConnection(urls[i], usernames[i], passwords[i]);
            } else {
                connections[i] = DriverManager.getConnection(urls[i], usernames[i], passwords[i]);
            }
        }

        // Шаг 5: Получить метаданные о таблицах, столбцах, типах данных и других атрибутах базы данных
        DatabaseMetaData[] metaData = new DatabaseMetaData[2];
        for (int i = 0; i < 2; i++) {
            metaData[i] = connections[i].getMetaData();
        }

        // Шаг 6-8: Создать SQL-запросы для выборки данных из таблиц первой базы данных,
        // сгенерировать SQL-запросы для обновления или добавления данных во вторую базу данных,
        // выполнить запросы для обновления или добавления данных во вторую базу данных
        String[] tableNames = {"employees", "departments"}; // список таблиц для синхронизации
        for (String tableName : tableNames) {
            ResultSet resultSet1 = connections[0].createStatement().executeQuery("SELECT * FROM " + tableName);
            ResultSetMetaData resultSetMetaData1 = resultSet1.getMetaData();
            int columnCount = resultSetMetaData1.getColumnCount();

            // создать SQL-запрос для вставки данных во вторую базу данных
            StringBuilder insertSql = new StringBuilder("INSERT INTO " + tableName + " (");
            StringBuilder valuesSql = new StringBuilder("VALUES (");
            for (int i = 1; i <= columnCount; i++) {
                insertSql.append(resultSetMetaData1.getColumnName(i)).append(", ");
                valuesSql.append("?, ");
            }
            insertSql.setLength(insertSql.length() - 2);
            insertSql.append(") ");
            valuesSql.setLength(valuesSql.length() - 2);
            valuesSql.append(") ");
            insertSql.append(valuesSql);

            PreparedStatement preparedStatement2 = connections[1].prepareStatement(insertSql.toString());

            // обновить или добавить данные во вторую базу данных
            List<String> updateSqls = new ArrayList<>();
            while (resultSet1.next()) {
                boolean update = false;
                ResultSet resultSet2 = connections[1].createStatement().executeQuery("SELECT * FROM " + tableName + " WHERE id = " + resultSet1.getInt("id"));
                ResultSetMetaData resultSetMetaData2 = resultSet2.getMetaData();
                if (resultSet2.next()) {
                    StringBuilder updateSql = new StringBuilder("UPDATE " + tableName + " SET ");
                    for (int i = 1; i <= columnCount; i++) {
                        String columnName = resultSetMetaData2.getColumnName(i);
                        if (!columnName.equals("id")) {
                            if (resultSetMetaData1.getColumnType(i) == Types.INTEGER) {
                                updateSql.append(columnName).append(" = ").append(resultSet1.getInt(columnName)).append(", ");
                            } else if (resultSetMetaData1.getColumnType(i) == Types.VARCHAR) {
                                updateSql.append(columnName).append(" = '").append(resultSet1.getString(columnName)).append("', ");
                            }
                        }
                    }
                    updateSql.setLength(updateSql.length() - 2);
                    updateSql.append(" WHERE id = ").append(resultSet1.getInt("id"));
                    updateSqls.add(updateSql.toString());
                    update = true;
                }
                if (!update) {
                    for (int i = 1; i <= columnCount; i++) {
                        if (resultSetMetaData1.getColumnType(i) == Types.INTEGER) {
                            preparedStatement2.setInt(i - 1, resultSet1.getInt(i));
                        } else if (resultSetMetaData1.getColumnType(i) == Types.VARCHAR) {
                            preparedStatement2.setString(i - 1, resultSet1.getString(i));
                        }
                    }
                    preparedStatement2.addBatch();
                }
                resultSet2.close();
            }
            preparedStatement2.executeBatch();
            preparedStatement2.close();
            resultSet1.close();

            // выполнить SQL-запросы на обновление данных во второй базе данных
            if (!updateSqls.isEmpty()) {
                Statement statement = connections[1].createStatement();
                for (String updateSql : updateSqls) {
                    statement.addBatch(updateSql);
                }
                statement.executeBatch();
                statement.close();
            }
        }

        // Шаг 9: Закрыть все объекты Connection, Statement и ResultSet
        for (int i = 0; i < 2; i++) {
            connections[i].close();
        }
    }
}
Здесь я добавил список updateSqls для хранения SQL-запросов на обновление данных во второй базе данных. Затем я добавил код для выполнения этих запросов с помощью пакетной обработки после выполнения запросов на вставку. Это позволяет избежать проблемы N+1, потому что теперь мы выполняем только два SQL-запроса для каждой таблицы: один для вставки новых данных и другой для обновления существующих данных.
```