package org.example;

import java.io.*;
import java.util.*;

public class DecisionTreeApplication {
    public static void main(String[] args) {
        // Чтение дерева решений из XML
        DecisionTree decisionTree = new DecisionTree();
        decisionTree.readFromXML("src/main/resources/input/hospitalize_result.xml");

        // Пример чтения данных из файла и применение дерева решений
        List<Map<String, String>> data = readData("src/main/resources/input/new_data.arff");

        // Классификация каждой строки данных
        for (Map<String, String> instance : data) {
            String result = decisionTree.classifyInstance(instance);
            System.out.println("Class: " + result);
        }
    }

    private static List<Map<String, String>> readData(String filePath) {
        List<Map<String, String>> data = new ArrayList<>();
        try (BufferedReader br = new BufferedReader(new FileReader(filePath))) {
            String line;
            String[] headers = null;
            while ((line = br.readLine()) != null) {
                if (line.startsWith("@")) {
                    // Пропускаем метаданные
                    if (line.startsWith("@attribute")) {
                        if (headers == null) {
                            headers = line.split(",");
                        }
                    }
                } else if (!line.isEmpty()) {
                    String[] values = line.split(",");
                    Map<String, String> instance = new HashMap<>();
                    for (int i = 0; i < headers.length; i++) {
                        instance.put(headers[i], values[i]);
                    }
                    data.add(instance);
                }
            }
        } catch (IOException e) {
            e.printStackTrace();
        }
        return data;
    }
}