// The `orca` command on Windows. It starts Node on Orca's own command line and hands on the arguments as they came: a batch file would have
// cmd.exe read them once more and lose what is quoted or stands on a second line. Orca has such a program, in Rust; this one needs no
// more than the compiler that the addons beside it need. Which Node, which script and which data folder stands in the file Orca writes
// next to it (orcad-cli-launcher.ts).
#include <windows.h>
#include <cwchar>
#include <fstream>
#include <iterator>
#include <string>

static int fail(const wchar_t* what) {
  std::fwprintf(stderr, L"orca: %ls\n", what);
  return 1;
}

static std::wstring wide(const std::string& text) {
  std::wstring out(MultiByteToWideChar(CP_UTF8, 0, text.data(), (int)text.size(), nullptr, 0), L'\0');
  MultiByteToWideChar(CP_UTF8, 0, text.data(), (int)text.size(), &out[0], (int)out.size());
  return out;
}

static std::wstring value(const std::string& config, const std::string& name) {
  const std::string key = "\n" + name + "=";
  const size_t at = config.find(key);
  if (at == std::string::npos) return L"";
  const size_t from = at + key.size();
  return wide(config.substr(from, config.find('\n', from) - from));
}

int wmain() {
  std::wstring self(32768, L'\0');
  self.resize(GetModuleFileNameW(nullptr, &self[0], (DWORD)self.size()));
  std::ifstream file((self.substr(0, self.find_last_of(L'\\') + 1) + L"orca-launcher.cfg").c_str(), std::ios::binary);
  const std::string config = "\n" + std::string(std::istreambuf_iterator<char>(file), std::istreambuf_iterator<char>());
  const std::wstring node = value(config, "node"), cli = value(config, "cli"), data = value(config, "user-data");
  if (node.empty() || cli.empty() || data.empty()) return fail(L"Daoris has not said yet where it is. Open it and try again.");

  SetEnvironmentVariableW(L"ORCA_USER_DATA_PATH", data.c_str());
  for (const wchar_t* name : {L"NODE_OPTIONS", L"NODE_REPL_EXTERNAL_MODULE", L"ELECTRON_RUN_AS_NODE", L"ORCA_WINDOWS_PACKAGED_CLI_LAUNCHER"}) SetEnvironmentVariableW(name, nullptr);

  // All that comes after this program's own name, which is quoted where there is a space in it.
  const wchar_t* rest = GetCommandLineW();
  for (bool quoted = false; *rest && (quoted || (*rest != L' ' && *rest != L'\t')); rest++) if (*rest == L'"') quoted = !quoted;
  std::wstring command = L"\"" + node + L"\" \"" + cli + L"\"" + rest;

  // Ctrl+C is for the command, whose answer this waits for.
  SetConsoleCtrlHandler(nullptr, TRUE);
  STARTUPINFOW start = {};
  GetStartupInfoW(&start);
  PROCESS_INFORMATION started = {};
  if (!CreateProcessW(node.c_str(), &command[0], nullptr, nullptr, TRUE, 0, nullptr, nullptr, &start, &started)) return fail(L"Node could not be started.");
  WaitForSingleObject(started.hProcess, INFINITE);
  DWORD code = 1;
  GetExitCodeProcess(started.hProcess, &code);
  return (int)code;
}
