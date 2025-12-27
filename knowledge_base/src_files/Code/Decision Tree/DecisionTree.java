package org.example;

import org.w3c.dom.Node.*;
import org.w3c.dom.*;
import javax.xml.parsers.*;
import java.io.File;
import java.util.*;

public class DecisionTree {
    private Node root;

    // Чтение дерева решений из XML файла
    public void readFromXML(String filePath) {
        try {
            File file = new File(filePath);
            DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
            DocumentBuilder builder = factory.newDocumentBuilder();
            Document document = builder.parse(file);
            document.getDocumentElement().normalize();

            Element rootElement = document.getDocumentElement();
            this.root = buildTreeFromXML(rootElement);
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    private Node buildTreeFromXML(Element element) {
        String nodeName = element.getNodeName();
        if ("leaf".equals(nodeName)) {
            String className = element.getAttribute("class");
            return new LeafNode(className);
        } else if ("decision".equals(nodeName)) {
            String attributeName = element.getAttribute("attribute");
            DecisionNode node = new DecisionNode(attributeName);
            NodeList children = element.getChildNodes();
            for (int i = 0; i < children.getLength(); i++) {
                if (children.item(i).getNodeType() == Node.ELEMENT_NODE) { // Проверка типа узла
                    Element childElement = (Element) children.item(i);
                    String attributeValue = childElement.getAttribute("value");
                    node.addBranch(attributeValue, buildTreeFromXML(childElement));
                }
            }
            return node;
        }
        return null;
    }

    private abstract class Node {
        public static final short ELEMENT_NODE = Node.ELEMENT_NODE;

        public abstract String classify(Map<String, String> instance);
    }

    private class DecisionNode extends Node {
        private String attribute;
        private Map<String, Node> branches;

        public DecisionNode(String attribute) {
            this.attribute = attribute;
            this.branches = new HashMap<>();
        }

        public void addBranch(String value, Node node) {
            branches.put(value, node);
        }

        @Override
        public String classify(Map<String, String> instance) {
            String value = instance.get(attribute);
            Node child = branches.get(value);
            if (child != null) {
                return child.classify(instance);
            } else {
                return "Unknown";
            }
        }
    }

    private class LeafNode extends Node {
        private String className;

        public LeafNode(String className) {
            this.className = className;
        }

        @Override
        public String classify(Map<String, String> instance) {
            return className;
        }
    }

    public String classifyInstance(Map<String, String> instance) {
        if (root != null) {
            return root.classify(instance);
        }
        return "Unknown";
    }
}