#include <jni.h>
#include <sys/stat.h>
#include <unistd.h>
#include <cerrno>
#include <cstdint>
#include <cstdio>
#include <string>

extern "C" JNIEXPORT jstring JNICALL
Java_dev_nexus_agent_MainActivity_nativeInspectModel(JNIEnv* env, jclass, jint fd) {
    struct stat info {};
    unsigned char header[8] = {};
    const bool stat_ok = fstat(fd, &info) == 0;
    const ssize_t count = pread(fd, header, sizeof(header), 0);
    const bool seekable = count == static_cast<ssize_t>(sizeof(header));
    const bool signature = seekable && header[0] == 'G' && header[1] == 'G'
            && header[2] == 'U' && header[3] == 'F';
    const uint32_t version = signature
            ? static_cast<uint32_t>(header[4])
                | (static_cast<uint32_t>(header[5]) << 8)
                | (static_cast<uint32_t>(header[6]) << 16)
                | (static_cast<uint32_t>(header[7]) << 24)
            : 0;
    char output[320];
    std::snprintf(output, sizeof(output),
            "{\"available\":true,\"seekable\":%s,\"signature\":%s,"
            "\"version\":%u,\"size\":%lld,\"errno\":%d,"
            "\"runtime\":\"llama.cpp_not_linked\"}",
            seekable ? "true" : "false", signature ? "true" : "false",
            version, stat_ok ? static_cast<long long>(info.st_size) : -1LL,
            seekable ? 0 : errno);
    return env->NewStringUTF(output);
}
