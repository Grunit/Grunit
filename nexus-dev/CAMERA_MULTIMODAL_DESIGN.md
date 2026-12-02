# NEXUS DEV — camera multimodal integration notes

Date: 2026-12-02
Pinned llama.cpp: `e5cd6e34ba1070a3e39c49d2388d7f188ef4fe35`

## Verified against the pinned headers

The following declarations were checked in the exact pinned source, not inferred from current `master`:

- `mtmd_init_from_file(mmproj_path, text_model, mtmd_context_params)` creates the projector context bound to the already loaded text model.
- `mtmd_helper_bitmap_init_from_buf(ctx, bytes, length, false, options)` accepts image file bytes and returns a wrapper containing an `mtmd_bitmap*`; the wrapper may also own a video helper and both resources must be released appropriately.
- `mtmd_tokenize(ctx, chunks, input_text, bitmaps, bitmap_count)` converts the text marker plus bitmap into multimodal chunks.
- `mtmd_helper_eval_chunks(ctx, llama_context, chunks, n_past, seq_id, n_batch, logits_last, new_n_past)` evaluates text and media chunks using the llama context.
- The helper API is explicitly documented as not thread-safe. Calls must be serialized with model inference and model release.

## Current NEXUS bridge implementation (CI/device verification pending)

- The Android app has a separate mmproj document picker. It copies the projector into app-private storage with a 2 GiB cap, GGUF signature/version check, SHA-256 and safe replacement.
- Loading the text model now optionally initializes `mtmd_context` against that exact `llama_model`. A projector is considered ready only when `mtmd_support_vision()` succeeds; a failed pairing leaves text inference available and reports a vision-specific error.
- The JNI image method accepts bounded image bytes (maximum 1.8 MiB) and a prompt. Java decodes the image data URL and schedules work on the same single-thread inference executor as text generation and model loading.
- Native image inference holds the shared model mutex, creates a bitmap wrapper, tokenizes the media marker, evaluates the multimodal chunks with `mtmd_helper_eval_chunks`, then continues decoding through the pinned fork's `llama_batch_ext` / `llama_process` path.
- The native bridge owns the `mtmd_context` and frees it before the llama context/model. Bitmap, video helper and input chunks use scoped cleanup. The context/KV state is cleared before and after the image request.
- The camera UI now has a question field and a local vision-analysis action. It does not claim image understanding unless the loaded text model + mmproj pair passed initialization.
- Added `native-vision-contract.test.js` to guard the JNI/mtmd integration assumptions. These source-level checks do not replace a successful native APK build or real inference.

## Remaining verification

1. Complete Android CI build and APK verification for the latest commit; fix any NDK/C++ errors before calling the integration buildable.
2. Test a known compatible vision model and matching mmproj (for example, a supported Qwen-VL pair) on a physical Android device, recording device RAM, load time, image latency and peak memory.
3. Verify JPEG and PNG import, incompatible projector handling, low-memory failures, repeated image requests and model replacement/release.
4. Add real OCR/programming-camera workflows only after a real vision response is verified. Physical-device validation remains outstanding.

## Explicit non-goals for this iteration

- Do not label a text-only coder GGUF as vision-capable.
- Do not claim OCR or image understanding until a compatible vision model and mmproj produce a real answer.
- Do not load arbitrary projector files or run inference on the UI thread.
- Do not report physical-device validation from an emulator or CI build.
