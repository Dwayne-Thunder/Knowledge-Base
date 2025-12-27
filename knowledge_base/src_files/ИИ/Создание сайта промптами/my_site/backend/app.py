from flask import Flask, jsonify
import mysql.connector
import os
import time
from mysql.connector import Error
from flask_cors import CORS

app = Flask(__name__)
CORS(app)  # Добавляем поддержку CORS

def db_connection(retries=5, delay=5):
    for i in range(retries):
        try:
            conn = mysql.connector.connect(
                host=os.getenv('DB_HOST', 'database'),
                user=os.getenv('DB_USER', 'user'),
                password=os.getenv('DB_PASSWORD', 'user_password'),
                database=os.getenv('DB_DATABASE', 'tire_shop')
            )
            print("✅ Успешное подключение к базе данных")
            return conn
        except Error as err:
            print(f"❌ Ошибка подключения (попытка {i+1}/{retries}): {err}")
            if i < retries - 1:
                print(f"⏳ Ожидание {delay} секунд перед повторной попыткой...")
                time.sleep(delay)
            else:
                print("⛔ Все попытки подключения исчерпаны")
                raise

@app.route('/api/test-db')
def test_db():
    try:
        conn = db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT 1")
        result = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify({"status": "success", "message": "Database connection OK", "result": result[0]})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route('/api/tires')
def get_tires():
    try:
        conn = db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute("SELECT * FROM tires")
        tires = cursor.fetchall()
        cursor.close()
        conn.close()
        
        if not tires:
            print("⚠️ В базе данных нет записей о шинах")
        else:
            print(f"✅ Получено {len(tires)} записей о шинах")
            
        return jsonify(tires)
    except Exception as e:
        print(f"❌ Ошибка при получении шин: {e}")
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000)