CREATE DATABASE IF NOT EXISTS tire_shop;
USE tire_shop;

CREATE TABLE tires (
    id INT AUTO_INCREMENT PRIMARY KEY,
    brand VARCHAR(50) NOT NULL,
    model VARCHAR(50) NOT NULL,
    size VARCHAR(20) NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    image_url VARCHAR(255)
);

INSERT INTO tires (brand, model, size, price, image_url) VALUES
('Michelin', 'Pilot Sport 4', '225/45 R17', 150.00, '/static/tires/michelin_pilot_sport4.jpg'),
('Bridgestone', 'Blizzak LM-32', '195/65 R15', 120.50, '/static/tires/bridgestone_blizzak.jpg'),
('Goodyear', 'Eagle F1', '235/55 R18', 140.75, '/static/tires/goodyear_eagle.jpg'),
('Pirelli', 'Cinturato P7', '205/55 R16', 135.25, '/static/tires/pirelli_cinturato.jpg');

GRANT ALL PRIVILEGES ON tire_shop.* TO 'user'@'%';
FLUSH PRIVILEGES;