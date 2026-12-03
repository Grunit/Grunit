#include <jni.h>
#include <android/log.h>
#include <atomic>
#include <algorithm>
#include <sys/stat.h>
#include <unistd.h>
#include <cerrno>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <mutex>
#include <chrono>
#include <string>
#include <vector>
#include <memory>

#if NEXUS_HAS_LLAMA
#include "llama.h"
#include "ggml-backend.h"
#include "mtmd.h"
#include "mtmd-helper.h"
#endif

namespace {
std::mutex g_mutex;
#if NEXUS_HAS_LLAMA
llama_model * g_model = nullptr;
mtmd_context * g_mtmd = nullptr;
llama_context * g_context = nullptr;
FILE * g_model_file = nullptr;
bool g_backend_ready = false;

std::string g_model_load_log;
std::mutex g_model_load_log_mutex;
std::atomic<unsigned int> g_model_load_log_count{0};

void capture_model_load_log(enum ggml_log_level level, const char * message, void * user_data) {
    if (!message || !user_data) return;
    auto * output = static_cast<std::string *>(user_data);
    g_model_load_log_count.fetch_add(1, std::memory_order_relaxed);
    constexpr size_t max_log_bytes = 8192;
    const char * level_name = "LOG";
    switch (level) {
        case GGML_LOG_LEVEL_DEBUG: level_name = "DEBUG"; break;
        case GGML_LOG_LEVEL_INFO: level_name = "INFO"; break;
        case GGML_LOG_LEVEL_WARN: level_name = "WARN"; break;
        case GGML_LOG_LEVEL_ERROR: level_name = "ERROR"; break;
        default: break;
    }
    std::string entry = std::string("[") + level_name + "] " + message;
    const int android_level = level == GGML_LOG_LEVEL_ERROR ? ANDROID_LOG_ERROR
            : (level == GGML_LOG_LEVEL_WARN ? ANDROID_LOG_WARN
            : (level == GGML_LOG_LEVEL_DEBUG ? ANDROID_LOG_DEBUG : ANDROID_LOG_INFO));
    __android_log_write(android_level, "NEXUS_LLAMA", entry.c_str());
    std::lock_guard<std::mutex> lock(g_model_load_log_mutex);
    const size_t incoming = entry.size();
    if (incoming >= max_log_bytes) {
        output->assign(entry.data() + incoming - max_log_bytes, max_log_bytes);
        return;
    }
    if (output->size() + incoming > max_log_bytes) {
        output->erase(0, output->size() + incoming - max_log_bytes);
    }
    output->append(entry);
}

void release_model_locked() {
    if (g_mtmd) { mtmd_free(g_mtmd); g_mtmd = nullptr; }
    if (g_context) { llama_free(g_context); g_context = nullptr; }
    if (g_model) { llama_model_free(g_model); g_model = nullptr; }
    if (g_model_file) { std::fclose(g_model_file); g_model_file = nullptr; }
}
#endif

std::string json_escape(const std::string &value) {
    std::string escaped;
    escaped.reserve(value.size() + 16);
    char hex[7];
    for (unsigned char c : value) {
        switch (c) {
            case '"': escaped += "\\\""; break;
            case '\\': escaped += "\\\\"; break;
            case '\b': escaped += "\\b"; break;
            case '\f': escaped += "\\f"; break;
            case '\n': escaped += "\\n"; break;
            case '\r': escaped += "\\r"; break;
            case '\t': escaped += "\\t"; break;
            default:
                if (c < 0x20) {
                    std::snprintf(hex, sizeof(hex), "\\u%04x", c);
                    escaped += hex;
                } else {
                    escaped += static_cast<char>(c);
                }
        }
    }
    return escaped;
}

jstring json_string(JNIEnv *env, const std::string &value) {
    return env->NewStringUTF(value.c_str());
}
}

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
#if NEXUS_HAS_LLAMA
    const char * runtime = "llama.cpp_linked";
#else
    const char * runtime = "llama.cpp_not_linked";
#endif
    std::snprintf(output, sizeof(output),
            "{\"available\":true,\"seekable\":%s,\"signature\":%s,"
            "\"version\":%u,\"size\":%lld,\"errno\":%d,\"runtime\":\"%s\"}",
            seekable ? "true" : "false", signature ? "true" : "false",
            version, stat_ok ? static_cast<long long>(info.st_size) : -1LL,
            seekable ? 0 : errno, runtime);
    return env->NewStringUTF(output);
}

extern "C" JNIEXPORT jstring JNICALL
Java_dev_nexus_agent_MainActivity_nativeLoadModel(
        JNIEnv *env, jclass, jint fd, jstring native_lib_dir, jint requested_context, jstring mmproj_path) {
#if NEXUS_HAS_LLAMA
    std::lock_guard<std::mutex> lock(g_mutex);
    release_model_locked();
    (void) native_lib_dir;

    // The CPU backend is linked as a direct dependency of nexus_native.
    // Android's linker loads DT_NEEDED dependencies before JNI_OnLoad/JNI calls,
    // so the GGML backend registration constructor runs without plugin dlopen.
    if (!g_backend_ready) {
        ggml_backend_reg_t cpu_backend = ggml_backend_reg_by_name("CPU");
        const size_t backend_count = ggml_backend_reg_count();
        if (!cpu_backend || backend_count == 0) {
            const std::string detail = "CPU backend GGML не зарегистрирован после загрузки нативных зависимостей. "
                    "Проверь прямую зависимость nexus_native от ggml-cpu. Зарегистрировано backend: "
                    + std::to_string(backend_count);
            return json_string(env, std::string(R"({"ok":false,"message":")")
                    + json_escape(detail) + "\"}");
        }
        llama_backend_init();
        g_backend_ready = true;
    }

    const int duplicate_fd = dup(fd);
    if (duplicate_fd < 0) return json_string(env, "{\"ok\":false,\"message\":\"Не удалось дублировать файловый дескриптор\"}");
    FILE * file = fdopen(duplicate_fd, "rb");
    if (!file) {
        close(duplicate_fd);
        return json_string(env, "{\"ok\":false,\"message\":\"Не удалось открыть модель как файл\"}");
    }
    std::rewind(file);
    auto model_params = llama_model_default_params();
    {
        std::lock_guard<std::mutex> log_lock(g_model_load_log_mutex);
        g_model_load_log.clear();
    }
    g_model_load_log_count.store(0, std::memory_order_relaxed);
    ggml_log_callback previous_log_callback = nullptr;
    void * previous_log_user_data = nullptr;
    ggml_log_get(&previous_log_callback, &previous_log_user_data);
    ggml_log_callback previous_llama_log_callback = nullptr;
    void * previous_llama_log_user_data = nullptr;
    llama_log_get(&previous_llama_log_callback, &previous_llama_log_user_data);
    // llama.cpp and GGML expose separate global logging callbacks. Capture both:
    // model-loading diagnostics are often emitted by llama.cpp itself.
    ggml_log_set(capture_model_load_log, &g_model_load_log);
    llama_log_set(capture_model_load_log, &g_model_load_log);
    llama_model * model = llama_model_load_from_file_ptr(file, model_params);
    llama_log_set(previous_llama_log_callback, previous_llama_log_user_data);
    ggml_log_set(previous_log_callback, previous_log_user_data);
    if (!model) {
        std::fclose(file);
        std::string detail;
        {
            std::lock_guard<std::mutex> log_lock(g_model_load_log_mutex);
            detail = g_model_load_log;
        }
        if (detail.empty()) {
            detail = "llama.cpp вернул nullptr без сообщений GGML (callback="
                    + std::to_string(g_model_load_log_count.load(std::memory_order_relaxed))
                    + "). Проверь Logcat с тегом NEXUS_LLAMA; также возможны нехватка RAM, неподдерживаемый тип тензора или ошибка чтения файла.";
        }
        return json_string(env, std::string("{\"ok\":false,\"message\":\"Не удалось загрузить GGUF: ")
                + json_escape(detail) + "\"}");
    }
    auto context_params = llama_context_default_params();
    const int requested = requested_context < 512 ? 512 : (requested_context > 4096 ? 4096 : requested_context);
    const int trained = llama_model_n_ctx_train(model);
    const int context_size = trained > 0 && trained < requested ? trained : requested;
    context_params.n_ctx = static_cast<uint32_t>(context_size);
    context_params.n_batch = 512;
    context_params.n_ubatch = 512;
    // Avoid oversubscribing thermally constrained phones. On mid-range ARM64
    // devices, six inference workers can trigger thermal throttling and reduce
    // sustained tokens/sec; keep two cores available for Android and UI work.
    const long online_cpus = sysconf(_SC_NPROCESSORS_ONLN);
    const int cpu_count = online_cpus > 0 ? static_cast<int>(online_cpus) : 4;
    const int inference_threads = std::max(1, std::min(4, cpu_count > 2 ? cpu_count - 2 : cpu_count));
    const int batch_threads = std::max(inference_threads, std::min(4, cpu_count));
    context_params.n_threads = inference_threads;
    context_params.n_threads_batch = batch_threads;
    llama_context * context = llama_init_from_model(model, context_params);
    if (!context) {
        llama_model_free(model);
        std::fclose(file);
        return json_string(env, "{\"ok\":false,\"message\":\"Не удалось создать контекст модели; возможно, недостаточно памяти\"}");
    }
    g_model = model;
    g_context = context;
    g_model_file = file;
    bool vision_ready = false;
    std::string vision_message = "Vision-модуль не выбран";
    const char * projector_path = mmproj_path ? env->GetStringUTFChars(mmproj_path, nullptr) : nullptr;
    if (projector_path && projector_path[0] != '\0') {
        auto mtmd_params = mtmd_context_params_default();
        mtmd_params.use_gpu = false;
        // Match image preprocessing to the device's CPU budget used by text inference.
        mtmd_params.n_threads = inference_threads;
        mtmd_params.warmup = false;
        g_mtmd = mtmd_init_from_file(projector_path, g_model, mtmd_params);
        if (g_mtmd && mtmd_support_vision(g_mtmd)) {
            vision_ready = true;
            vision_message = "Vision-проектор загружен и совместим с текстовой моделью";
        } else {
            if (g_mtmd) { mtmd_free(g_mtmd); g_mtmd = nullptr; }
            vision_message = "mmproj не удалось загрузить для этой модели. Проверь совместимость пары GGUF";
        }
    }
    if (projector_path) env->ReleaseStringUTFChars(mmproj_path, projector_path);
    char desc[128] = {};
    llama_model_desc(g_model, desc, sizeof(desc));
    char output[640];
    std::snprintf(output, sizeof(output), "{\"ok\":true,\"model\":\"%s\",\"context\":%d,\"runtime\":\"llama.cpp\",\"visionReady\":%s,\"visionMessage\":\"%s\"}",
            json_escape(desc).c_str(), context_size, vision_ready ? "true" : "false", json_escape(vision_message).c_str());
    return env->NewStringUTF(output);
#else
    (void) fd; (void) native_lib_dir; (void) requested_context; (void) mmproj_path;
    return json_string(env, "{\"ok\":false,\"message\":\"Эта сборка не содержит llama.cpp\"}");
#endif
}

static size_t complete_utf8_prefix(const std::string &value) {
    size_t i = 0;
    size_t complete = 0;
    while (i < value.size()) {
        const unsigned char lead = static_cast<unsigned char>(value[i]);
        size_t width = 0;
        if (lead <= 0x7f) width = 1;
        else if ((lead & 0xe0) == 0xc0) width = 2;
        else if ((lead & 0xf0) == 0xe0) width = 3;
        else if ((lead & 0xf8) == 0xf0) width = 4;
        else break;
        if (i + width > value.size()) break;
        bool valid = true;
        for (size_t j = 1; j < width; ++j) {
            if ((static_cast<unsigned char>(value[i + j]) & 0xc0) != 0x80) { valid = false; break; }
        }
        if (!valid) break;
        i += width;
        complete = i;
    }
    return complete;
}

extern "C" JNIEXPORT jstring JNICALL
Java_dev_nexus_agent_MainActivity_nativeGenerate(JNIEnv *env, jclass, jstring jprompt, jint max_tokens, jobject callback) {
#if NEXUS_HAS_LLAMA
    std::lock_guard<std::mutex> lock(g_mutex);
    if (!g_model || !g_context) return json_string(env, "{\"ok\":false,\"message\":\"Сначала загрузи модель\"}");
    const char * raw_prompt = env->GetStringUTFChars(jprompt, nullptr);
    if (!raw_prompt) return json_string(env, "{\"ok\":false,\"message\":\"Пустой запрос\"}");
    std::string prompt(raw_prompt);
    env->ReleaseStringUTFChars(jprompt, raw_prompt);
    if (prompt.empty() || prompt.size() > 12000) return json_string(env, "{\"ok\":false,\"message\":\"Запрос пустой или превышает 12 КБ\"}");

    llama_memory_clear(llama_get_memory(g_context), true);
    const llama_vocab * vocab = llama_model_get_vocab(g_model);

    // Prefer the chat template embedded in GGUF metadata. This gives instruction/chat
    // models their expected role markers; fall back to plain completion for base models.
    std::string formatted_prompt = prompt;
    bool template_applied = false;
    const char * chat_template = llama_model_chat_template(g_model, nullptr);
    if (chat_template && chat_template[0] != '\0') {
        const llama_chat_message messages[] = {
            {"system", "You are NEXUS DEV, an offline software development assistant. Reply in Russian unless asked otherwise. Be precise. Never claim to have edited files, run commands, or tested code unless the host explicitly reports that result."},
            {"user", prompt.c_str()}
        };
        const size_t suggested = prompt.size() * 2 + 2048;
        std::vector<char> rendered(suggested);
        int32_t rendered_size = llama_chat_apply_template(
                chat_template, messages, sizeof(messages) / sizeof(messages[0]),
                true, rendered.data(), static_cast<int32_t>(rendered.size()));
        if (rendered_size > 0 && static_cast<size_t>(rendered_size) < rendered.size()) {
            formatted_prompt.assign(rendered.data(), static_cast<size_t>(rendered_size));
            template_applied = true;
        }
    }

    if (formatted_prompt.empty() || formatted_prompt.size() > 24000) {
        return json_string(env, "{\\\"ok\\\":false,\\\"message\\\":\\\"Подготовленный запрос превышает безопасный лимит\\\"}");
    }
    std::vector<llama_token> tokens(formatted_prompt.size() + 32);
    int32_t token_count = llama_tokenize(vocab, formatted_prompt.c_str(), static_cast<int32_t>(formatted_prompt.size()),
            tokens.data(), static_cast<int32_t>(tokens.size()), !template_applied, template_applied);
    if (token_count < 0) {
        tokens.resize(static_cast<size_t>(-token_count));
        token_count = llama_tokenize(vocab, formatted_prompt.c_str(), static_cast<int32_t>(formatted_prompt.size()),
                tokens.data(), static_cast<int32_t>(tokens.size()), !template_applied, template_applied);
    }
    if (token_count <= 0) return json_string(env, "{\"ok\":false,\"message\":\"Не удалось токенизировать запрос\"}");
    tokens.resize(static_cast<size_t>(token_count));
    if (tokens.size() + 8 >= llama_n_ctx(g_context)) return json_string(env, "{\"ok\":false,\"message\":\"Запрос превышает размер контекста модели\"}");

    jmethodID on_chunk = nullptr;
    jmethodID on_progress = nullptr;
    if (callback) {
        jclass callback_class = env->GetObjectClass(callback);
        if (callback_class) {
            on_chunk = env->GetMethodID(callback_class, "onChunk", "(Ljava/lang/String;)V");
            if (env->ExceptionCheck()) { env->ExceptionClear(); on_chunk = nullptr; }
            on_progress = env->GetMethodID(callback_class, "onProgress", "(Ljava/lang/String;)V");
            if (env->ExceptionCheck()) { env->ExceptionClear(); on_progress = nullptr; }
            env->DeleteLocalRef(callback_class);
        }
    }
    auto report_progress = [&](const char * message) {
        if (!callback || !on_progress) return;
        jstring value = env->NewStringUTF(message);
        if (!value) return;
        env->CallVoidMethod(callback, on_progress, value);
        env->DeleteLocalRef(value);
        if (env->ExceptionCheck()) env->ExceptionClear();
    };
    report_progress("Подготавливаю запрос и шаблон диалога…");

    llama_batch_ext * batch = llama_batch_ext_init(g_context);
    if (!batch) return json_string(env, "{\"ok\":false,\"message\":\"Не удалось создать пакет токенов\"}");
    bool valid = true;
    // Prefill in bounded chunks so long prompts yield real progress updates instead
    // of leaving the UI silent during one large llama_process() call.
    constexpr size_t prefill_chunk_tokens = 128;
    for (size_t offset = 0; offset < tokens.size(); offset += prefill_chunk_tokens) {
        llama_batch_ext_clear(batch);
        const size_t chunk_end = std::min(tokens.size(), offset + prefill_chunk_tokens);
        for (size_t i = offset; i < chunk_end; ++i) {
            const int32_t idx = llama_batch_ext_add_token(batch, 0, tokens[i]);
            const llama_pos pos = static_cast<llama_pos>(i);
            if (idx < 0 || !llama_batch_ext_set_pos(batch, idx, &pos)
                    || !llama_batch_ext_set_output_logits(batch, idx, i + 1 == tokens.size())) {
                valid = false;
                break;
            }
        }
        if (!valid || llama_process(g_context, LLAMA_PROCESS_TYPE_DECODE, batch) != 0) {
            llama_batch_ext_free(batch);
            return json_string(env, "{\"ok\":false,\"message\":\"Ошибка обработки входного запроса\"}");
        }
        const std::string progress = "Обработан контекст: " + std::to_string(chunk_end)
                + " из " + std::to_string(tokens.size()) + " токенов";
        report_progress(progress.c_str());
    }
    report_progress("Контекст готов. Начинаю выдавать ответ…");
    auto sampler_params = llama_sampler_chain_default_params();
    llama_sampler * sampler = llama_sampler_chain_init(sampler_params);
    llama_sampler_chain_add(sampler, llama_sampler_init_greedy());
    std::string output;
    size_t streamed_bytes = 0;
    const int limit = max_tokens < 1 ? 1 : (max_tokens > 512 ? 512 : max_tokens);
    llama_pos position = static_cast<llama_pos>(tokens.size());
    int generated_tokens = 0;
    const auto generation_start = std::chrono::steady_clock::now();
    for (int i = 0; i < limit; ++i) {
        const llama_token token = llama_sampler_sample(sampler, g_context, -1);
        if (llama_vocab_is_eog(vocab, token)) break;
        char piece[256];
        const int32_t piece_size = llama_token_to_piece(vocab, token, piece, sizeof(piece), 0, false);
        if (piece_size < 0) break;
        llama_sampler_accept(sampler, token);
        llama_batch_ext_clear(batch);
        const int32_t idx = llama_batch_ext_add_token(batch, 0, token);
        if (idx < 0 || !llama_batch_ext_set_pos(batch, idx, &position)
                || !llama_batch_ext_set_output_logits(batch, idx, true)
                || llama_process(g_context, LLAMA_PROCESS_TYPE_DECODE, batch) != 0) break;
        ++position;
        ++generated_tokens;
        if (piece_size > 0) output.append(piece, static_cast<size_t>(piece_size));
        if (generated_tokens == 1 || generated_tokens % 16 == 0) {
            const std::string progress = "Генерирую ответ: " + std::to_string(generated_tokens) + " токенов";
            report_progress(progress.c_str());
        }
        // Flush as soon as a complete UTF-8 character is available. Waiting for
        // eight tokens made short answers look frozen on slower mobile CPUs.
        if (on_chunk) {
            const size_t safe_end = complete_utf8_prefix(output);
            if (safe_end > streamed_bytes) {
                const std::string chunk = output.substr(streamed_bytes, safe_end - streamed_bytes);
                jstring java_chunk = env->NewStringUTF(chunk.c_str());
                if (java_chunk) {
                    env->CallVoidMethod(callback, on_chunk, java_chunk);
                    env->DeleteLocalRef(java_chunk);
                }
                if (env->ExceptionCheck()) env->ExceptionClear();
                streamed_bytes = safe_end;
            }
        }
    }
    if (on_chunk) {
        const size_t safe_end = complete_utf8_prefix(output);
        if (safe_end > streamed_bytes) {
            const std::string chunk = output.substr(streamed_bytes, safe_end - streamed_bytes);
            jstring java_chunk = env->NewStringUTF(chunk.c_str());
            if (java_chunk) {
                env->CallVoidMethod(callback, on_chunk, java_chunk);
                env->DeleteLocalRef(java_chunk);
            }
            if (env->ExceptionCheck()) env->ExceptionClear();
        }
    }
    const auto generation_end = std::chrono::steady_clock::now();
    const auto generation_ms = std::chrono::duration_cast<std::chrono::milliseconds>(generation_end - generation_start).count();
    llama_sampler_free(sampler);
    llama_batch_ext_free(batch);
    return json_string(env, std::string("{\"ok\":true,\"text\":\"") + json_escape(output)
            + "\",\"generated_tokens\":" + std::to_string(generated_tokens)
            + ",\"generation_ms\":" + std::to_string(generation_ms) + "}");
#else
    (void) jprompt; (void) max_tokens;
    return json_string(env, "{\"ok\":false,\"message\":\"Эта сборка не содержит llama.cpp\"}");
#endif
}

extern "C" JNIEXPORT jstring JNICALL
Java_dev_nexus_agent_MainActivity_nativeGenerateImage(
        JNIEnv *env, jclass, jbyteArray image_bytes, jstring jprompt, jint max_tokens) {
#if NEXUS_HAS_LLAMA
    std::lock_guard<std::mutex> lock(g_mutex);
    if (!g_model || !g_context) return json_string(env, "{\"ok\":false,\"message\":\"Сначала загрузи текстовую модель\"}");
    if (!g_mtmd || !mtmd_support_vision(g_mtmd)) return json_string(env, "{\"ok\":false,\"message\":\"Vision-проектор не загружен или несовместим с моделью. Выбери mmproj и перезагрузи модель\"}");
    if (!image_bytes || !jprompt) return json_string(env, "{\"ok\":false,\"message\":\"Не передано изображение или описание задачи\"}");

    const jsize image_size = env->GetArrayLength(image_bytes);
    if (image_size <= 0 || image_size > 1800 * 1024) return json_string(env, "{\"ok\":false,\"message\":\"Размер JPEG должен быть от 1 байта до 1,8 МБ\"}");
    std::vector<unsigned char> image(static_cast<size_t>(image_size));
    env->GetByteArrayRegion(image_bytes, 0, image_size, reinterpret_cast<jbyte *>(image.data()));
    if (env->ExceptionCheck()) {
        env->ExceptionClear();
        return json_string(env, "{\"ok\":false,\"message\":\"Не удалось прочитать JPEG из Android\"}");
    }

    const char * raw_prompt = env->GetStringUTFChars(jprompt, nullptr);
    if (!raw_prompt) return json_string(env, "{\"ok\":false,\"message\":\"Не удалось прочитать вопрос к изображению\"}");
    std::string prompt(raw_prompt);
    env->ReleaseStringUTFChars(jprompt, raw_prompt);
    if (prompt.empty() || prompt.size() > 10000) return json_string(env, "{\"ok\":false,\"message\":\"Вопрос пустой или превышает 10 КБ\"}");

    const std::string user_content = prompt + "\n" + mtmd_get_marker(g_mtmd);
    std::string formatted_prompt = user_content;
    bool template_applied = false;
    const char * chat_template = llama_model_chat_template(g_model, nullptr);
    if (chat_template && chat_template[0] != '\0') {
        const llama_chat_message messages[] = {
            {"system", "You are NEXUS DEV, an offline visual software development assistant. Reply in Russian unless asked otherwise. Describe only visible evidence. If the image is a screenshot or code, explain relevant details accurately."},
            {"user", user_content.c_str()}
        };
        const size_t suggested = user_content.size() * 2 + 2048;
        std::vector<char> rendered(suggested);
        const int32_t rendered_size = llama_chat_apply_template(
                chat_template, messages, sizeof(messages) / sizeof(messages[0]),
                true, rendered.data(), static_cast<int32_t>(rendered.size()));
        if (rendered_size > 0 && static_cast<size_t>(rendered_size) < rendered.size()) {
            formatted_prompt.assign(rendered.data(), static_cast<size_t>(rendered_size));
            template_applied = true;
        }
    }
    if (formatted_prompt.empty() || formatted_prompt.size() > 24000) {
        return json_string(env, "{\"ok\":false,\"message\":\"Подготовленный запрос к изображению превышает безопасный лимит\"}");
    }

    mtmd_helper_init_opt bitmap_options = mtmd_helper_init_opt_default();
    mtmd_helper_bitmap_wrapper wrapper = mtmd_helper_bitmap_init_from_buf(
            g_mtmd, image.data(), image.size(), false, bitmap_options);
    std::unique_ptr<mtmd_bitmap, decltype(&mtmd_bitmap_free)> bitmap(wrapper.bitmap, &mtmd_bitmap_free);
    std::unique_ptr<mtmd_helper_video, decltype(&mtmd_helper_video_free)> video(wrapper.video_ctx, &mtmd_helper_video_free);
    if (!bitmap) return json_string(env, "{\"ok\":false,\"message\":\"Vision-модуль не смог декодировать изображение. Проверь формат JPEG\"}");

    std::unique_ptr<mtmd_input_chunks, decltype(&mtmd_input_chunks_free)> chunks(
            mtmd_input_chunks_init(), &mtmd_input_chunks_free);
    if (!chunks) return json_string(env, "{\"ok\":false,\"message\":\"Не удалось создать контейнер vision-токенов\"}");
    mtmd_input_text text_input = {
        formatted_prompt.c_str(), formatted_prompt.size(), !template_applied, true
    };
    const mtmd_bitmap * bitmaps[] = { bitmap.get() };
    const int32_t tokenize_result = mtmd_tokenize(g_mtmd, chunks.get(), &text_input, bitmaps, 1);
    if (tokenize_result != 0) {
        return json_string(env, "{\"ok\":false,\"message\":\"Не удалось подготовить изображение для этой vision-модели\"}");
    }

    llama_memory_clear(llama_get_memory(g_context), true);
    llama_pos new_n_past = 0;
    const int32_t eval_result = mtmd_helper_eval_chunks(
            g_mtmd, g_context, chunks.get(), 0, 0, 512, true, &new_n_past);
    if (eval_result != 0) {
        llama_memory_clear(llama_get_memory(g_context), true);
        return json_string(env, "{\"ok\":false,\"message\":\"Vision-модель не смогла обработать изображение. Проверь совместимость и доступную память\"}");
    }
    if (new_n_past + 8 >= static_cast<llama_pos>(llama_n_ctx(g_context))) {
        llama_memory_clear(llama_get_memory(g_context), true);
        return json_string(env, "{\"ok\":false,\"message\":\"Изображение и запрос не помещаются в контекст модели\"}");
    }

    llama_batch_ext * batch = llama_batch_ext_init(g_context);
    if (!batch) {
        llama_memory_clear(llama_get_memory(g_context), true);
        return json_string(env, "{\"ok\":false,\"message\":\"Не удалось создать пакет генерации\"}");
    }
    auto sampler_params = llama_sampler_chain_default_params();
    llama_sampler * sampler = llama_sampler_chain_init(sampler_params);
    if (!sampler) {
        llama_batch_ext_free(batch);
        llama_memory_clear(llama_get_memory(g_context), true);
        return json_string(env, "{\"ok\":false,\"message\":\"Не удалось создать сэмплер генерации\"}");
    }
    llama_sampler_chain_add(sampler, llama_sampler_init_greedy());
    std::string output;
    const int limit = max_tokens < 1 ? 1 : (max_tokens > 384 ? 384 : max_tokens);
    llama_pos position = new_n_past;
    int generated_tokens = 0;
    bool decode_failed = false;
    const auto generation_start = std::chrono::steady_clock::now();
    for (int i = 0; i < limit; ++i) {
        const llama_token token = llama_sampler_sample(sampler, g_context, -1);
        if (llama_vocab_is_eog(llama_model_get_vocab(g_model), token)) break;
        char piece[256];
        const int32_t piece_size = llama_token_to_piece(llama_model_get_vocab(g_model), token, piece, sizeof(piece), 0, false);
        if (piece_size > 0) output.append(piece, static_cast<size_t>(piece_size));
        llama_sampler_accept(sampler, token);
        llama_batch_ext_clear(batch);
        const int32_t idx = llama_batch_ext_add_token(batch, 0, token);
        if (idx < 0 || !llama_batch_ext_set_pos(batch, idx, &position)
                || !llama_batch_ext_set_output_logits(batch, idx, true)
                || llama_process(g_context, LLAMA_PROCESS_TYPE_DECODE, batch) != 0) {
            decode_failed = true;
            break;
        }
        ++position;
        ++generated_tokens;
    }
    const auto generation_end = std::chrono::steady_clock::now();
    const auto generation_ms = std::chrono::duration_cast<std::chrono::milliseconds>(generation_end - generation_start).count();
    llama_sampler_free(sampler);
    llama_batch_ext_free(batch);
    llama_memory_clear(llama_get_memory(g_context), true);
    if (decode_failed) {
        return json_string(env, std::string("{\"ok\":false,\"message\":\"Ошибка декодирования ответа vision-модели\",\"generated_tokens\":")
                + std::to_string(generated_tokens) + "}");
    }
    return json_string(env, std::string("{\"ok\":true,\"text\":\"") + json_escape(output)
            + "\",\"generated_tokens\":" + std::to_string(generated_tokens)
            + ",\"generation_ms\":" + std::to_string(generation_ms) + "}");
#else
    (void) image_bytes; (void) jprompt; (void) max_tokens;
    return json_string(env, "{\"ok\":false,\"message\":\"Эта сборка не содержит llama.cpp\"}");
#endif
}

extern "C" JNIEXPORT void JNICALL
Java_dev_nexus_agent_MainActivity_nativeReleaseModel(JNIEnv *, jclass) {
#if NEXUS_HAS_LLAMA
    std::lock_guard<std::mutex> lock(g_mutex);
    release_model_locked();
#endif
}
