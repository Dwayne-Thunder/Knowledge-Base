#include <iostream>
#include <utility> 

using namespace std;

template <typename T>
class customVector {
private:
    T* data;
    unsigned int capacity;
    unsigned int size;

public:
    customVector() : data(nullptr), capacity(0), size(0) {}

    explicit customVector(unsigned int tmpCapacity) : data(new T[tmpCapacity]), capacity(tmpCapacity), size(0) {}

    ~customVector() {
        delete[] data;
    }

    void push_back(const T& value) {
        cout << "lvalue push back" << endl;
        if (size >= capacity) {
            unsigned int new_capacity = (capacity == 0) ? 1 : capacity * 2;
            reserve(new_capacity);
        }
        data[size++] = value;
    }

    void push_back(T&& value) {
        cout << "rvalue push back" << endl;
        if (size >= capacity) {
            unsigned int new_capacity = (capacity == 0) ? 1 : capacity * 2;
            reserve(new_capacity);
        }
        data[size++] = move(value);
    }

    T& at(unsigned int index) {
        if (index >= size) {
            return nullptr;
        }
        return data[index];
    }

    void clear() {
        delete[] data;
        data = nullptr;
        capacity = 0;
        size = 0;
    }

    void pop_back() {
        if (size > 0) {
            --size;
        }
    }

    void reserve(unsigned int new_capacity) {
        cout << "realocate memory" << endl;
        if (new_capacity <= capacity) {
            return;
        }

        T* new_data = new T[new_capacity];
        for (unsigned int i = 0; i < size; ++i) {
            new_data[i] = move(data[i]);
        }

        delete[] data;
        data = new_data;
        capacity = new_capacity;
    }

    unsigned int getSize() const {
        return size;
    }

    unsigned int getCapacity() const {
        return capacity;
    }
};

int main() {
    customVector<int> c(1);
    int a;

    c.push_back(2);
    c.push_back(3);
    c.push_back(a);
    c.push_back(move(a));
    cout << c.getSize() << " " << c.getCapacity() << endl;

    return 0;
}