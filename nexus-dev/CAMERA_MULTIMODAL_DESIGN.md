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

## Existing NEXUS bridge constraints

- Current Android bridge loads one text GGUF from a file descriptor. There is no mmproj picker, no retained mmproj path, and no image JNI method.
- Current text generation uses the pinned fork's `llama_batch_ext` / `llama_process` path.
- The mtmd helper evaluation path is a separate API path. Do not call it concurrently with current inference, and do not assume the custom `llama_process` path is interchangeable with the helper's llama decode path.
- Camera images are currently converted to JPEG data URLs in Java/WebView, capped at about 1.8 MiB. This is suitable as an input transport starting point, but should be passed as bounded bytes to JNI rather than round-tripping through an oversized JS string.

## Safe implementation sequence

1. Add a separate mmproj document picker and copy the chosen projector into app-private storage. Never silently pair an arbitrary mmproj with a text GGUF.
2. Add compatibility checks: projector load must succeed against the currently loaded text model; expose clear mismatch and memory errors.
3. Add a serialized JNI image-inference entry point accepting bounded JPEG bytes, a short prompt, and the app-private mmproj path.
4. Keep an owned `mtmd_context` and clean it up before releasing/replacing the text model. Ensure bitmap wrapper, bitmap, video helper, chunks and temporary buffers are released on every error path.
5. Use `mtmd_tokenize` and `mtmd_helper_eval_chunks` with a reset context/KV state. Continue generation only through a decode path compatible with the same llama context; verify this against the pinned source before wiring UI.
6. Add native/API tests and CI build checks. Then test with a known supported vision model + its matching mmproj on a physical Android device.

## Explicit non-goals for this iteration

- Do not label a text-only coder GGUF as vision-capable.
- Do not claim OCR or image understanding until a compatible vision model and mmproj produce a real answer.
- Do not load arbitrary projector files or run inference on the UI thread.
- Do not report physical-device validation from an emulator or CI build.
