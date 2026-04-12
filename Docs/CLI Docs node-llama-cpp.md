CLI
Usage

npx --no node-llama-cpp <command> [options]
Commands
Command	Description
node-llama-cpp pull [urls..]
Download models from URLs
node-llama-cpp chat [modelPath]
Chat with a model
node-llama-cpp init [name]
Generate a new node-llama-cpp project from a template
node-llama-cpp complete [modelPath]
Generate a completion for a given text
node-llama-cpp infill [modelPath]
Generate an infill completion for a given suffix and prefix texts
node-llama-cpp inspect <command>
Inspect the inner workings of node-llama-cpp
node-llama-cpp source <command>
Manage llama.cpp source code

init command
Generate a new node-llama-cpp project from a template

INFO

This command is also available via:


npm create node-llama-cpp@latest [name]
Usage

npx --no node-llama-cpp init [name]
Options
Option	Description
--name [string]	Project name (string)
--template [string]	Template to use. If omitted, you will be prompted to select one (string) 
choices: node-typescript, electron-typescript-react

--model [string]	Model URI to use. If omitted, you will be prompted to select one interactively (string)
--gpu [string]	Compute layer implementation type to use for llama.cpp (default: Uses the latest local build, and fallbacks to "auto") (string) 
choices: auto, metal, cuda, vulkan, false

-h, --help	Show help
-v, --version	Show version number

chat command
Chat with a model

Usage

npx --no node-llama-cpp chat [modelPath]
Options
Option	Description
-m [string], --modelPath [string], --model [string], --path [string], --url [string], --uri [string]	Model file to use for the chat. Can be a path to a local file or a URI of a model file to download. Leave empty to choose from a list of recommended models (string)
-H [string], --header [string]	Headers to use when downloading a model from a URL, in the format key: value. You can pass this option multiple times to add multiple headers. (string[])
--gpu [string]	Compute layer implementation type to use for llama.cpp. If omitted, uses the latest local build, and fallbacks to "auto" (default: Uses the latest local build, and fallbacks to "auto") (string) 
choices: auto, metal, cuda, vulkan, false

-i, --systemInfo	Print llama.cpp system info (default: false) (boolean)
-s [string], --systemPrompt [string]	System prompt to use against the model (string)
--systemPromptFile [string]	Path to a file to load text from and use as as the model system prompt (string)
--prompt [string]	First prompt to automatically send to the model when starting the chat (string)
--promptFile [string]	Path to a file to load text from and use as a first prompt to automatically send to the model when starting the chat (string)
-w [string], --wrapper [string]	Chat wrapper to use. Use auto to automatically select a wrapper based on the model's metadata and tokenizer (default: auto) (string) 
choices: auto, general, deepSeek, qwen, llama3.2-lightweight, llama3.1, llama3, llama2Chat, mistral, alpacaChat, functionary, chatML, falconChat, gemma, harmony, seed

--noJinja	Don't use a Jinja wrapper, even if it's the best option for the model (default: false) (boolean)
-c <number>, --contextSize <number>	Context size to use for the model context (default: Automatically determined based on the available VRAM) (number)
-b <number>, --batchSize <number>	Batch size to use for the model context (number)
--flashAttention, --fa	Enable flash attention (default: false) (boolean)
--swaFullCache, --noSwa	Disable SWA (Sliding Window Attention) on supported models (default: false) (boolean)
--noTrimWhitespace, --noTrim	Don't trim whitespaces from the model response (default: false) (boolean)
-g [string], --grammar [string]	Restrict the model response to a specific grammar, like JSON for example (default: text) (string) 
choices: text, json, list, arithmetic, japanese, chess

--jsonSchemaGrammarFile [string], --jsgf [string]	File path to a JSON schema file, to restrict the model response to only generate output that conforms to the JSON schema (string)
--threads <number>	Number of threads to use for the evaluation of tokens (default: Number of cores that are useful for math on the current machine) (number)
-t <number>, --temperature <number>	Temperature is a hyperparameter that controls the randomness of the generated text. It affects the probability distribution of the model's output tokens. A higher temperature (e.g., 1.5) makes the output more random and creative, while a lower temperature (e.g., 0.5) makes the output more focused, deterministic, and conservative. The suggested temperature is 0.8, which provides a balance between randomness and determinism. At the extreme, a temperature of 0 will always pick the most likely next token, leading to identical outputs in each run. Set to 0 to disable. (default: 0) (number)
--minP <number>, --mp <number>	From the next token candidates, discard the percentage of tokens with the lowest probability. For example, if set to 0.05, 5% of the lowest probability tokens will be discarded. This is useful for generating more high-quality results when using a high temperature. Set to a value between 0 and 1 to enable. Only relevant when temperature is set to a value greater than 0. (default: 0) (number)
-k <number>, --topK <number>	Limits the model to consider only the K most likely next tokens for sampling at each step of sequence generation. An integer number between 1 and the size of the vocabulary. Set to 0 to disable (which uses the full vocabulary). Only relevant when temperature is set to a value greater than 0. (default: 40) (number)
-p <number>, --topP <number>	Dynamically selects the smallest set of tokens whose cumulative probability exceeds the threshold P, and samples the next token only from this set. A float number between 0 and 1. Set to 1 to disable. Only relevant when temperature is set to a value greater than 0. (default: 0.95) (number)
--seed <number>	Used to control the randomness of the generated text. Only relevant when using temperature. (default: The current epoch time) (number)
--xtc [string]	Exclude Top Choices (XTC) removes the top tokens from consideration and avoids more obvious and repetitive generations. probability (a number between 0 and 1) controls the chance that the top tokens will be removed in the next token generation step, threshold (a number between 0 and 1) controls the minimum probability of a token for it to be removed. Set this argument to probability,threshold to set both values. For example, 0.5,0.1 (string)
--gpuLayers <number>, --gl <number>	number of layers to store in VRAM (default: Automatically determined based on the available VRAM) (number)
--repeatPenalty <number>, --rp <number>	Prevent the model from repeating the same token too much. Set to 1 to disable. (default: 1.1) (number)
--lastTokensRepeatPenalty <number>, --rpn <number>	Number of recent tokens generated by the model to apply penalties to repetition of (default: 64) (number)
--penalizeRepeatingNewLine, --rpnl	Penalize new line tokens. set --no-penalizeRepeatingNewLine or --no-rpnl to disable (default: true) (boolean)
--repeatFrequencyPenalty <number>, --rfp <number>	For n time a token is in the punishTokens array, lower its probability by n * repeatFrequencyPenalty. Set to a value between 0 and 1 to enable. (number)
--repeatPresencePenalty <number>, --rpp <number>	Lower the probability of all the tokens in the punishTokens array by repeatPresencePenalty. Set to a value between 0 and 1 to enable. (number)
--dryRepeatPenaltyStrength <number>, --drps <number>, --dryStrength <number>	The strength for DRY (Do Repeat Yourself) penalties. A number between 0 and 1, where 0 means no DRY penalties, and 1 means full strength DRY penalties. The recommended value is 0.8. (default: 0) (number)
--dryRepeatPenaltyBase <number>, --drpb <number>, --dryBase <number>	The base value for the exponential penality calculation for DRY (Do Repeat Yourself) penalties. A higher value will lead to more aggressive penalization of repetitions. (default: 1.75) (number)
--dryRepeatPenaltyAllowedLength <number>, --drpal <number>, --dryAllowedLength <number>	The maximum sequence length (in tokens) that DRY (Do Repeat Yourself) will allow to be repeated without being penalized. Repetitions shorter than or equal to this length will not be penalized. (default: 2) (number)
--dryRepeatPenaltyLastTokens <number>, --drplt <number>, --dryLastTokens <number>	Number of recent tokens generated by the model for DRY (Do Repeat Yourself) to consider for sequence repetition matching. Set to -1 to consider all tokens in the context sequence. Setting to 0 will disable DRY penalties. (default: -1) (number)
--maxTokens <number>, --mt <number>	Maximum number of tokens to generate in responses. Set to 0 to disable. Set to -1 to set to the context size (default: 0) (number)
--reasoningBudget <number>, --tb <number>, --thinkingBudget <number>, --thoughtsBudget <number>	Maximum number of tokens the model can use for thoughts. Set to 0 to disable reasoning (default: 75% of the context size) (number)
--noHistory, --nh	Don't load or save chat history (default: false) (boolean)
--environmentFunctions, --ef	Provide access to environment functions like getDate and getTime (default: false) (boolean)
--tokenPredictionDraftModel [string], --dm [string], --draftModel [string]	Model file to use for draft sequence token prediction (speculative decoding). Can be a path to a local file or a URI of a model file to download (string)
--tokenPredictionModelContextSize <number>, --dc <number>, --draftContextSize <number>, --draftContext <number>	Max context size to use for the draft sequence token prediction model context (default: 4096) (number)
-d, --debug	Print llama.cpp info and debug logs (default: false) (boolean)
--numa [string]	NUMA allocation policy. See the numa option on the getLlama method for more information (default: false) (string) 
choices: distribute, isolate, numactl, mirror, false

--meter	Print how many tokens were used as input and output for each response (default: false) (boolean)
--timing	Print how how long it took to generate each response (default: false) (boolean)
--noMmap	Disable mmap (memory-mapped file) usage (default: false) (boolean)
--useDirectIo	Use Direct I/O usage when available (default: false) (boolean)
--printTimings, --pt	Print llama.cpp's internal timings after each response (default: false) (boolean)
-h, --help	Show help
-v, --version	Show version number

pull command
Download models from URLs

A wrapper around ipull to download model files as fast as possible with parallel connections and other optimizations.

Automatically handles split and binary-split models files, so only pass the URI to the first file of a model.

If a file already exists and its size matches the expected size, it will not be downloaded again unless the --override flag is used.

The supported URI schemes are:

HTTP: https://, http://
Hugging Face: hf:<user>/<model>:<quant> (:<quant> is optional, but recommended)
Hugging Face: hf:<user>/<model>/<file-path>#<branch> (#<branch> is optional)
Learn more about using model URIs in the Downloading Models guide.

To programmatically download a model file in your code, use createModelDownloader()

Usage

npx --no node-llama-cpp pull [urls..]
Options
Required
Option	Description
--urls [string], --url [string], --uris [string], --uri [string]	A .gguf model URI to pull.
Pass multiple URIs to download multiple models at once. (string[]) (required)
Optional
Option	Description
-H [string], --header [string]	Headers to use when downloading a model from a URL, in the format key: value. You can pass this option multiple times to add multiple headers. (string[])
-o, --override	Override existing model files (default: false) (boolean)
--noProgress	Do not show a progress bar while downloading (default: false) (boolean)
--noTempFile, --noTemp	Delete the temporary file when canceling the download (default: false) (boolean)
-d [string], --directory [string], --dir [string]	Directory to save the model to (default: ~/.node-llama-cpp/models) (string)
-n [string], --filename [string], --name [string]	Filename to save the model as. Can only be used if a single URL is passed (string)
-p <number>, --parallel <number>	Maximum parallel downloads (default: 4) (number)

> source command
Manage llama.cpp source code

Usage

npx --no node-llama-cpp source <command>
Commands
Command	Description
node-llama-cpp source download
Download a release of llama.cpp and compile it
node-llama-cpp source build
Compile the currently downloaded llama.cpp source code
node-llama-cpp source clear [type]
Clear files created by node-llama-cpp

> source download command
Download a release of llama.cpp and compile it

NOTE

node-llama-cpp ships with a git bundle of the release of llama.cpp it was built with, so when you run the source download command without specifying a specific release or repo, it will use the bundled git bundle instead of downloading the release from GitHub.

This is useful for building from source on machines that aren't connected to the internet.

INFO

If the build fails on macOS with the error "/usr/bin/cc" is not able to compile a simple test program, try running xcode-select --install to install the Xcode command line tools.

To programmatically call this command in your code, call the DownloadLlamaCppCommand function:


import {DownloadLlamaCppCommand} from "node-llama-cpp/commands";
await DownloadLlamaCppCommand({});
Note: The node-llama-cpp/commands import is subject to change and is unsupported inside Electron

Usage

npx --no node-llama-cpp source download
Options
Option	Description
--repo [string]	The GitHub repository to download a release of llama.cpp from. Can also be set via the NODE_LLAMA_CPP_REPO environment variable (default: ggml-org/llama.cpp) (string)
--release [string]	The tag of the llama.cpp release to download. Set to latest to download the latest release. Can also be set via the NODE_LLAMA_CPP_REPO_RELEASE environment variable (default: <current build>) (string)
-a [string], --arch [string]	The architecture to compile llama.cpp for (string)
-t [string], --nodeTarget [string]	The Node.js version to compile llama.cpp for. Example: v18.0.0 (string)
--gpu [string]	Compute layer implementation type to use for llama.cpp (default: auto) (string) 
choices: auto, metal, cuda, vulkan, false

--skipBuild, --sb	Skip building llama.cpp after downloading it (default: false) (boolean)
--noBundle, --nb	Download a llama.cpp release only from GitHub, even if a local git bundle exists for the release (default: false) (boolean)
--noUsageExample, --nu	Don't print code usage example after building (default: false) (boolean)
-h, --help	Show help
-v, --version	Show version number
To set custom cmake options that are supported by llama.cpp's cmake build, set an environment variable of the option prefixed with NODE_LLAMA_CPP_CMAKE_OPTION_.

> source build command
Compile the currently downloaded llama.cpp source code

INFO

If the build fails on macOS with the error "/usr/bin/cc" is not able to compile a simple test program, try running xcode-select --install to install the Xcode command line tools.

To programmatically call this command in your code, call the BuildLlamaCppCommand function:


import {BuildLlamaCppCommand} from "node-llama-cpp/commands";
await BuildLlamaCppCommand({});
Note: The node-llama-cpp/commands import is subject to change and is unsupported inside Electron

Usage

npx --no node-llama-cpp source build
Options
Option	Description
-a [string], --arch [string]	The architecture to compile llama.cpp for (string)
-t [string], --nodeTarget [string]	The Node.js version to compile llama.cpp for. Example: v18.0.0 (string)
--gpu [string]	Compute layer implementation type to use for llama.cpp (default: auto) (string) 
choices: auto, metal, cuda, vulkan, false

--noUsageExample, --nu	Don't print code usage example after building (default: false) (boolean)
-h, --help	Show help
-v, --version	Show version number
To set custom cmake options that are supported by llama.cpp's cmake build, set an environment variable of the option prefixed with NODE_LLAMA_CPP_CMAKE_OPTION_.

> source clear command
Clear files created by node-llama-cpp

To programmatically call this command in your code, call the ClearLlamaCppBuildCommand function:


import {ClearLlamaCppBuildCommand} from "node-llama-cpp/commands";
await ClearLlamaCppBuildCommand({type: "all"});
Note: The node-llama-cpp/commands import is subject to change and is unsupported inside Electron

Usage

npx --no node-llama-cpp source clear [type]
Options
Option	Description
--type [string]	Files to clear (default: all) (string) 
choices: source, builds, cmake, all

-h, --help	Show help
-v, --version	Show version number

> complete command
Generate a completion for a given text

Usage

npx --no node-llama-cpp complete [modelPath]
Options
Option	Description
-m [string], --modelPath [string], --model [string], --path [string], --url [string], --uri [string]	Model file to use for the completion. Can be a path to a local file or a URI of a model file to download. Leave empty to choose from a list of recommended models (string)
-H [string], --header [string]	Headers to use when downloading a model from a URL, in the format key: value. You can pass this option multiple times to add multiple headers. (string[])
--gpu [string]	Compute layer implementation type to use for llama.cpp. If omitted, uses the latest local build, and fallbacks to "auto" (default: Uses the latest local build, and fallbacks to "auto") (string) 
choices: auto, metal, cuda, vulkan, false

-i, --systemInfo	Print llama.cpp system info (default: false) (boolean)
--text [string]	First text to automatically start generating completion for (string)
--textFile [string]	Path to a file to load text from and use as the first text to automatically start generating completion for (string)
-c <number>, --contextSize <number>	Context size to use for the model context (default: Automatically determined based on the available VRAM) (number)
-b <number>, --batchSize <number>	Batch size to use for the model context (number)
--flashAttention, --fa	Enable flash attention (default: false) (boolean)
--swaFullCache, --noSwa	Disable SWA (Sliding Window Attention) on supported models (default: false) (boolean)
--threads <number>	Number of threads to use for the evaluation of tokens (default: Number of cores that are useful for math on the current machine) (number)
-t <number>, --temperature <number>	Temperature is a hyperparameter that controls the randomness of the generated text. It affects the probability distribution of the model's output tokens. A higher temperature (e.g., 1.5) makes the output more random and creative, while a lower temperature (e.g., 0.5) makes the output more focused, deterministic, and conservative. The suggested temperature is 0.8, which provides a balance between randomness and determinism. At the extreme, a temperature of 0 will always pick the most likely next token, leading to identical outputs in each run. Set to 0 to disable. (default: 0) (number)
--minP <number>, --mp <number>	From the next token candidates, discard the percentage of tokens with the lowest probability. For example, if set to 0.05, 5% of the lowest probability tokens will be discarded. This is useful for generating more high-quality results when using a high temperature. Set to a value between 0 and 1 to enable. Only relevant when temperature is set to a value greater than 0. (default: 0) (number)
-k <number>, --topK <number>	Limits the model to consider only the K most likely next tokens for sampling at each step of sequence generation. An integer number between 1 and the size of the vocabulary. Set to 0 to disable (which uses the full vocabulary). Only relevant when temperature is set to a value greater than 0. (default: 40) (number)
-p <number>, --topP <number>	Dynamically selects the smallest set of tokens whose cumulative probability exceeds the threshold P, and samples the next token only from this set. A float number between 0 and 1. Set to 1 to disable. Only relevant when temperature is set to a value greater than 0. (default: 0.95) (number)
--seed <number>	Used to control the randomness of the generated text. Only relevant when using temperature. (default: The current epoch time) (number)
--xtc [string]	Exclude Top Choices (XTC) removes the top tokens from consideration and avoids more obvious and repetitive generations. probability (a number between 0 and 1) controls the chance that the top tokens will be removed in the next token generation step, threshold (a number between 0 and 1) controls the minimum probability of a token for it to be removed. Set this argument to probability,threshold to set both values. For example, 0.5,0.1 (string)
--gpuLayers <number>, --gl <number>	number of layers to store in VRAM (default: Automatically determined based on the available VRAM) (number)
--repeatPenalty <number>, --rp <number>	Prevent the model from repeating the same token too much. Set to 1 to disable. (default: 1.1) (number)
--lastTokensRepeatPenalty <number>, --rpn <number>	Number of recent tokens generated by the model to apply penalties to repetition of (default: 64) (number)
--penalizeRepeatingNewLine, --rpnl	Penalize new line tokens. set --no-penalizeRepeatingNewLine or --no-rpnl to disable (default: true) (boolean)
--repeatFrequencyPenalty <number>, --rfp <number>	For n time a token is in the punishTokens array, lower its probability by n * repeatFrequencyPenalty. Set to a value between 0 and 1 to enable. (number)
--repeatPresencePenalty <number>, --rpp <number>	Lower the probability of all the tokens in the punishTokens array by repeatPresencePenalty. Set to a value between 0 and 1 to enable. (number)
--dryRepeatPenaltyStrength <number>, --drps <number>, --dryStrength <number>	The strength for DRY (Do Repeat Yourself) penalties. A number between 0 and 1, where 0 means no DRY penalties, and 1 means full strength DRY penalties. The recommended value is 0.8. (default: 0) (number)
--dryRepeatPenaltyBase <number>, --drpb <number>, --dryBase <number>	The base value for the exponential penality calculation for DRY (Do Repeat Yourself) penalties. A higher value will lead to more aggressive penalization of repetitions. (default: 1.75) (number)
--dryRepeatPenaltyAllowedLength <number>, --drpal <number>, --dryAllowedLength <number>	The maximum sequence length (in tokens) that DRY (Do Repeat Yourself) will allow to be repeated without being penalized. Repetitions shorter than or equal to this length will not be penalized. (default: 2) (number)
--dryRepeatPenaltyLastTokens <number>, --drplt <number>, --dryLastTokens <number>	Number of recent tokens generated by the model for DRY (Do Repeat Yourself) to consider for sequence repetition matching. Set to -1 to consider all tokens in the context sequence. Setting to 0 will disable DRY penalties. (default: -1) (number)
--maxTokens <number>, --mt <number>	Maximum number of tokens to generate in responses. Set to 0 to disable. Set to -1 to set to the context size (default: 0) (number)
--tokenPredictionDraftModel [string], --dm [string], --draftModel [string]	Model file to use for draft sequence token prediction (speculative decoding). Can be a path to a local file or a URI of a model file to download (string)
--tokenPredictionModelContextSize <number>, --dc <number>, --draftContextSize <number>, --draftContext <number>	Max context size to use for the draft sequence token prediction model context (default: 4096) (number)
-d, --debug	Print llama.cpp info and debug logs (default: false) (boolean)
--numa [string]	NUMA allocation policy. See the numa option on the getLlama method for more information (default: false) (string) 
choices: distribute, isolate, numactl, mirror, false

--meter	Log how many tokens were used as input and output for each response (default: false) (boolean)
--timing	Print how how long it took to generate each response (default: false) (boolean)
--noMmap	Disable mmap (memory-mapped file) usage (default: false) (boolean)
--useDirectIo	Use Direct I/O usage when available (default: false) (boolean)
--printTimings, --pt	Print llama.cpp's internal timings after each response (default: false) (boolean)
-h, --help	Show help
-v, --version	Show version number

> infill command
Generate an infill completion for a given suffix and prefix texts

Usage

npx --no node-llama-cpp infill [modelPath]
Options
Option	Description
-m [string], --modelPath [string], --model [string], --path [string], --url [string], --uri [string]	Model file to use for the infill. Can be a path to a local file or a URI of a model file to download. Leave empty to choose from a list of recommended models (string)
-H [string], --header [string]	Headers to use when downloading a model from a URL, in the format key: value. You can pass this option multiple times to add multiple headers. (string[])
--gpu [string]	Compute layer implementation type to use for llama.cpp. If omitted, uses the latest local build, and fallbacks to "auto" (default: Uses the latest local build, and fallbacks to "auto") (string) 
choices: auto, metal, cuda, vulkan, false

-i, --systemInfo	Print llama.cpp system info (default: false) (boolean)
--prefix [string]	First prefix text to automatically load (string)
--prefixFile [string]	Path to a file to load prefix text from automatically (string)
--suffix [string]	First suffix text to automatically load. Requires prefix or prefixFile to be set (string)
--suffixFile [string]	Path to a file to load suffix text from automatically. Requires prefix or prefixFile to be set (string)
-c <number>, --contextSize <number>	Context size to use for the model context (default: Automatically determined based on the available VRAM) (number)
-b <number>, --batchSize <number>	Batch size to use for the model context (number)
--flashAttention, --fa	Enable flash attention (default: false) (boolean)
--swaFullCache, --noSwa	Disable SWA (Sliding Window Attention) on supported models (default: false) (boolean)
--threads <number>	Number of threads to use for the evaluation of tokens (default: Number of cores that are useful for math on the current machine) (number)
-t <number>, --temperature <number>	Temperature is a hyperparameter that controls the randomness of the generated text. It affects the probability distribution of the model's output tokens. A higher temperature (e.g., 1.5) makes the output more random and creative, while a lower temperature (e.g., 0.5) makes the output more focused, deterministic, and conservative. The suggested temperature is 0.8, which provides a balance between randomness and determinism. At the extreme, a temperature of 0 will always pick the most likely next token, leading to identical outputs in each run. Set to 0 to disable. (default: 0) (number)
--minP <number>, --mp <number>	From the next token candidates, discard the percentage of tokens with the lowest probability. For example, if set to 0.05, 5% of the lowest probability tokens will be discarded. This is useful for generating more high-quality results when using a high temperature. Set to a value between 0 and 1 to enable. Only relevant when temperature is set to a value greater than 0. (default: 0) (number)
-k <number>, --topK <number>	Limits the model to consider only the K most likely next tokens for sampling at each step of sequence generation. An integer number between 1 and the size of the vocabulary. Set to 0 to disable (which uses the full vocabulary). Only relevant when temperature is set to a value greater than 0. (default: 40) (number)
-p <number>, --topP <number>	Dynamically selects the smallest set of tokens whose cumulative probability exceeds the threshold P, and samples the next token only from this set. A float number between 0 and 1. Set to 1 to disable. Only relevant when temperature is set to a value greater than 0. (default: 0.95) (number)
--seed <number>	Used to control the randomness of the generated text. Only relevant when using temperature. (default: The current epoch time) (number)
--xtc [string]	Exclude Top Choices (XTC) removes the top tokens from consideration and avoids more obvious and repetitive generations. probability (a number between 0 and 1) controls the chance that the top tokens will be removed in the next token generation step, threshold (a number between 0 and 1) controls the minimum probability of a token for it to be removed. Set this argument to probability,threshold to set both values. For example, 0.5,0.1 (string)
--gpuLayers <number>, --gl <number>	number of layers to store in VRAM (default: Automatically determined based on the available VRAM) (number)
--repeatPenalty <number>, --rp <number>	Prevent the model from repeating the same token too much. Set to 1 to disable. (default: 1.1) (number)
--lastTokensRepeatPenalty <number>, --rpn <number>	Number of recent tokens generated by the model to apply penalties to repetition of (default: 64) (number)
--penalizeRepeatingNewLine, --rpnl	Penalize new line tokens. set --no-penalizeRepeatingNewLine or --no-rpnl to disable (default: true) (boolean)
--repeatFrequencyPenalty <number>, --rfp <number>	For n time a token is in the punishTokens array, lower its probability by n * repeatFrequencyPenalty. Set to a value between 0 and 1 to enable. (number)
--repeatPresencePenalty <number>, --rpp <number>	Lower the probability of all the tokens in the punishTokens array by repeatPresencePenalty. Set to a value between 0 and 1 to enable. (number)
--dryRepeatPenaltyStrength <number>, --drps <number>, --dryStrength <number>	The strength for DRY (Do Repeat Yourself) penalties. A number between 0 and 1, where 0 means no DRY penalties, and 1 means full strength DRY penalties. The recommended value is 0.8. (default: 0) (number)
--dryRepeatPenaltyBase <number>, --drpb <number>, --dryBase <number>	The base value for the exponential penality calculation for DRY (Do Repeat Yourself) penalties. A higher value will lead to more aggressive penalization of repetitions. (default: 1.75) (number)
--dryRepeatPenaltyAllowedLength <number>, --drpal <number>, --dryAllowedLength <number>	The maximum sequence length (in tokens) that DRY (Do Repeat Yourself) will allow to be repeated without being penalized. Repetitions shorter than or equal to this length will not be penalized. (default: 2) (number)
--dryRepeatPenaltyLastTokens <number>, --drplt <number>, --dryLastTokens <number>	Number of recent tokens generated by the model for DRY (Do Repeat Yourself) to consider for sequence repetition matching. Set to -1 to consider all tokens in the context sequence. Setting to 0 will disable DRY penalties. (default: -1) (number)
--maxTokens <number>, --mt <number>	Maximum number of tokens to generate in responses. Set to 0 to disable. Set to -1 to set to the context size (default: 0) (number)
--tokenPredictionDraftModel [string], --dm [string], --draftModel [string]	Model file to use for draft sequence token prediction (speculative decoding). Can be a path to a local file or a URI of a model file to download (string)
--tokenPredictionModelContextSize <number>, --dc <number>, --draftContextSize <number>, --draftContext <number>	Max context size to use for the draft sequence token prediction model context (default: 4096) (number)
-d, --debug	Print llama.cpp info and debug logs (default: false) (boolean)
--numa [string]	NUMA allocation policy. See the numa option on the getLlama method for more information (default: false) (string) 
choices: distribute, isolate, numactl, mirror, false

--meter	Log how many tokens were used as input and output for each response (default: false) (boolean)
--timing	Print how how long it took to generate each response (default: false) (boolean)
--noMmap	Disable mmap (memory-mapped file) usage (default: false) (boolean)
--useDirectIo	Use Direct I/O usage when available (default: false) (boolean)
--printTimings, --pt	Print llama.cpp's internal timings after each response (default: false) (boolean)
-h, --help	Show help
-v, --version	Show version number

> inspect command
Inspect the inner workings of node-llama-cpp

Usage

npx --no node-llama-cpp inspect <command>
Commands
Command	Description
node-llama-cpp inspect gpu
Show the detected GPU types and their VRAM usage
node-llama-cpp inspect gguf [modelPath]
Inspect a GGUF file
node-llama-cpp inspect measure [modelPath]
Measure VRAM consumption of a GGUF model file with all possible combinations of gpu layers and context sizes
node-llama-cpp inspect estimate [modelPath]
Estimate the compatibility of a model with the current hardware


> inspect gguf command
Inspect a GGUF file

Usage

npx --no node-llama-cpp inspect gguf [modelPath]
Options
Required
Option	Description
-m [string], --modelPath [string], --model [string], --path [string], --url [string], --uri [string]	The path or URI of the GGUF file to inspect. If a URI is provided, the metadata will be read from the remote file without downloading the entire file. (string) (required)
Optional
Option	Description
-H [string], --header [string]	Headers to use when reading a model file from a URL, in the format key: value. You can pass this option multiple times to add multiple headers. (string[])
-k [string], --key [string]	A single metadata key to print the value of. If not provided, all metadata will be printed. If the key is .chatTemplate then the chat template of the model will be formatted and printed. (string)
-s, --noSplice	When split files are detected, it reads the metadata of the first file and splices the tensorInfo from all the parts. Use this flag to disable that behavior and read only the given file (default: false) (boolean)
-t, --fullTensorInfo	Show the full tensor info (default: false) (boolean)
--fullMetadataArrays, --ma	Print the full arrays in the metadata. Caution: those arrays can be extremely large and cover the entire terminal screen. Use with caution. (default: false) (boolean)
--plainJson	Print the output as plain JSON with no formatting. Useful for piping the output to other commands. The output won't truncate any values, so it may be extremely large. Use with caution. (default: false) (boolean)
--outputToJsonFile [string]	Path to a file to write the output to as JSON. The output won't truncate any values. The output won't be printed to the console (string)

> inspect measure command
Measure VRAM consumption of a GGUF model file with all possible combinations of gpu layers and context sizes

Usage

npx --no node-llama-cpp inspect measure [modelPath]
Options
Option	Description
-m [string], --modelPath [string], --model [string], --path [string], --url [string], --uri [string]	Model file to use for the measurements. Can be a path to a local file or a URI of a model file to download. Leave empty to choose from a list of recommended models (string)
-H [string], --header [string]	Headers to use when downloading a model from a URL, in the format key: value. You can pass this option multiple times to add multiple headers. (string[])
--gpu [string]	Compute layer implementation type to use for llama.cpp. If omitted, uses the latest local build, and fallbacks to "auto" (default: Uses the latest local build, and fallbacks to "auto") (string) 
choices: auto, metal, cuda, vulkan, false

--minLayers <number>, --mnl <number>	Minimum number of layers to offload to the GPU (default: 1) (number)
--maxLayers <number>, --mxl <number>	Maximum number of layers to offload to the GPU (default: All layers) (number)
--minContextSize <number>, --mncs <number>	Minimum context size (default: 512) (number)
--maxContextSize <number>, --mxcs <number>	Maximum context size (default: Train context size) (number)
--flashAttention, --fa	Enable flash attention for the context (default: false) (boolean)
--swaFullCache, --noSwa	Disable SWA (Sliding Window Attention) on supported models (default: false) (boolean)
-b <number>, --batchSize <number>	Batch size to use for the model context (number)
-n <number>, --measures <number>	Number of context size measures to take for each gpu layers count (default: 10) (number)
--memory [string]	Type of memory to measure (default: vram) (string) 
choices: vram, ram, all

--noMmap	Disable mmap (memory-mapped file) usage (default: false) (boolean)
--noDirectIo	Disable Direct I/O usage when available (default: false) (boolean)
--printHeaderBeforeEachLayer, --ph	Print header before each layer's measures (default: true) (boolean)
--evaluateText [string], --evaluate [string], --et [string]	Text to evaluate with the model (string)
--repeatEvaluateText <number>, --repeatEvaluate <number>, --ret <number>	Number of times to repeat the evaluation text before sending it for evaluation, in order to make it longer (default: 1) (number)
-h, --help	Show help
-v, --version	Show version number

> inspect estimate command
Estimate the compatibility of a model with the current hardware

Usage

npx --no node-llama-cpp inspect estimate [modelPath]
Options
Option	Description
--noMmap	Disable mmap (memory-mapped file) usage (default: false) (boolean)
--swaFullCache, --noSwa	Disable SWA (Sliding Window Attention) on supported models (default: false) (boolean)
Required
Option	Description
-m [string], --modelPath [string], --model [string], --path [string], --url [string], --uri [string]	The path or URI of the GGUF file to use. If a URI is provided, the metadata will be read from the remote file without downloading the entire file. (string) (required)
Optional
Option	Description
-H [string], --header [string]	Headers to use when reading a model file from a URL, in the format key: value. You can pass this option multiple times to add multiple headers. (string[])
--gpu [string]	Compute layer implementation type to use for llama.cpp. If omitted, uses the latest local build, and fallbacks to "auto" (default: Uses the latest local build, and fallbacks to "auto") (string) 
choices: auto, metal, cuda, vulkan, false

--gpuLayers <number>, --gl <number>	number of layers to store in VRAM. Set to max to use all the layers the model has (default: Automatically determined based on the available VRAM) (number)
-c <number>, --contextSize <number>	Context size to use for the model context. Set to max or train to use the training context size. Note that the train context size is not necessarily what you should use for inference, and a big context size will use a lot of memory (default: Automatically determined based on the available VRAM) (number)
-e, --embedding	Whether to estimate for creating an embedding context (default: false) (boolean)




