# Repair context

Creates a compact, bounded feedback object for a local repair planner. It extracts failed step IDs, error messages, completed step statuses, static diagnostic findings, recurring error signatures, and a few previously verified solution patterns. Build errors are classified into likely Android SDK, Gradle, Kotlin/JVM, npm/Node.js, and Python root-cause categories with bounded next checks.

All feedback is untrusted data. It does not authorize file writes, command execution, retries, or treating a prior fix as correct. Every new patch must still pass the safe-step executor's quality gate and explicit approval; verification must be run separately by the host.

Secret redaction covers common token/password patterns but is heuristic and cannot guarantee removal of all sensitive data. The module does not execute a model or access storage/network/filesystem.
