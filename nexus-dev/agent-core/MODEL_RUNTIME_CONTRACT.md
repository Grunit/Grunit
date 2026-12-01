# Local Model Runtime Contract

The host runtime must expose `generate(request)` and explicitly set `networkEnabled: false`. Missing offline declaration is rejected. Requests always set `networkAllowed: false`, bound prompt/output and token counts, and clamp temperature. This contract is not an inference engine; host must ensure process isolation, offline networking and model-file validation.
