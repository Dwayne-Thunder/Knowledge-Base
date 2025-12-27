#include <iostream>
#include <vector>
#include <cmath>
#include <numeric>
#include <algorithm>

using namespace std;

double likelihoodLog(const vector<double>& data, double lambda) {
    double likelihoodValue = 0.0;
    for (double value : data) {
        if (lambda == 0) {
            likelihoodValue += log(value);
        }
        else {
            double sumWithOp = 0.0;
            for (double value1 : data)
                sumWithOp += (pow(value1, lambda) - 1) / lambda;
            likelihoodValue += (lambda - 1) * log(value) - lambda / 2 * pow((pow(value, lambda) - 1) / lambda - sumWithOp / data.size(), 2);
        }
    }
    return likelihoodValue;
}

double optimalLambda(const vector<double>& data) {
    double optimalLambda, maxLogLikelihood = -std::numeric_limits<double>::infinity();
    for (double lambda = -2.0; lambda <= 2.0; lambda += 0.001) {
        double logLikelihoodValue = likelihoodLog(data, lambda);
        if (logLikelihoodValue > maxLogLikelihood) {
            maxLogLikelihood = logLikelihoodValue;
            optimalLambda = lambda;
        }
    }
    return optimalLambda;
}

double optimalLambda(const vector<vector<double>>& data) {
    vector<double> lambdas;
    for (vector<double> data1 : data) {
        auto res = optimalLambda(data1);
        lambdas.push_back(res);
    }
    sort(lambdas.begin(), lambdas.end());
    return lambdas.at(lambdas.size() / 2 + 1);
}

int main() {
    vector<vector<double>> a = { { 1.1, 22, 3.3, 44, 5.5, 11, 7.7, 18.8, 99 } , { 1.1, 22, 3.3, 44, 5.5, 11, 7.7, 18.8, 99 }, { 1.1, 22, 3.3, 44, 5.5, 11, 7.7, 18.8, 99 }};

    cout << optimalLambda(a);

    return 0;
}