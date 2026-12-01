# Build failure analyzer

Maps common Android/Gradle, Kotlin/JVM, npm/Node.js, and Python build-log patterns to likely root causes and bounded next checks. It does not execute commands, edit files, or claim that a suggested repair is correct.

All matches are advisory: the first visible error may be a symptom, and full logs can contain a more specific root cause. Evidence is clipped and common credential formats are redacted heuristically. Every proposed patch still passes the existing quality gate and explicit approval; success requires a real host verification run.
