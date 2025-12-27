#include <iostream>
#include <utility>

using namespace std;

template<typename T>
struct has_move_constructor {
private:
    template<typename T>
    static char test(decltype(T(declval<T&&>()))*);

    template<typename T>
    static long test(...);

public:
    static constexpr bool value = sizeof(test<T>(nullptr)) == sizeof(char);
};

template<typename T>
struct has_copy_constructor {
private:
    template<typename T>
    static char test(decltype(T(std::declval<T&>()))*);

    template<typename T>
    static long test(...);

public:
    static constexpr bool value = sizeof(test<T>(nullptr)) == sizeof(char);
};

class MyClass {
public:
    MyClass() {};
    MyClass(MyClass&&) { cout << "MyClass::move" << endl;};
	MyClass(const MyClass&) = delete;
};

class AnotherClass {
public:
    AnotherClass() {};
    AnotherClass(AnotherClass&) {cout << "AnotherClass::copy" << endl;};
    AnotherClass(AnotherClass&&) = delete;   
};

int main() {
    cout << boolalpha;
    cout << "MyClass: has_move_constructor: " << has_move_constructor<MyClass>::value << endl; //  true
    cout << "AnotherClass: has_move_constructor: " << has_move_constructor<AnotherClass>::value << endl; //  false

    cout << "MyClass: has_copy_constructor: " << has_copy_constructor<MyClass>::value << endl; //  false
    cout << "AnotherClass: has_copy_constructor: " << has_copy_constructor<AnotherClass>::value << endl; //  true
    return 0;
}