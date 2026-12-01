cmake_minimum_required(VERSION 3.22.1)
project(nexus_native LANGUAGES CXX)

add_library(nexus_native SHARED native_bridge.cpp)
target_compile_features(nexus_native PRIVATE cxx_std_17)
target_compile_options(nexus_native PRIVATE -Wall -Wextra -Werror)
