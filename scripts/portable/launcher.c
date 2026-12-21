/* The Windows launcher runs exactly the files listed at build time. */
#define WIN32_LEAN_AND_MEAN
#define _WIN32_WINNT 0x0A00
#include <windows.h>
#include <objbase.h>
#include <strsafe.h>
#include <zstd.h>

struct entry { const wchar_t *name; DWORD size; };
struct frame { DWORD packed, raw; };
#include "payload.h"

#define COUNT(a) (sizeof(a) / sizeof((a)[0]))

static BOOL join(wchar_t *out, const wchar_t *dir, const wchar_t *leaf) {
    return SUCCEEDED(StringCchPrintfW(out, MAX_PATH, L"%ls\\%ls", dir, leaf));
}

/* Use a fresh directory, even for two simultaneous launches. */
static BOOL make_root(wchar_t *root) {
    wchar_t temp[MAX_PATH], name[40];
    GUID guid;
    DWORD len = GetTempPathW(MAX_PATH, temp);
    if (!len || len >= MAX_PATH || FAILED(CoCreateGuid(&guid)) ||
        !StringFromGUID2(&guid, name, COUNT(name))) return FALSE;
    return SUCCEEDED(StringCchPrintfW(root, MAX_PATH, L"%ls%ls", temp, name)) &&
           CreateDirectoryW(root, NULL);
}

/* Decode ahead while the main thread writes the preceding frame. A buffer
   is reused only after all of its bytes have been written. */
#define BUFFERS 3
struct task {
    const BYTE *source;
    BYTE *dest;
    struct frame frame;
    PTP_WORK work;
    BOOL ok;
};

static void CALLBACK decode(PTP_CALLBACK_INSTANCE instance, void *context, PTP_WORK work) {
    (void)instance; (void)work;
    struct task *job = context;
    /* Zstandard verifies the content checksum included in every frame. */
    job->ok = ZSTD_decompress(job->dest, BLOCK_SIZE, job->source, job->frame.packed)
              == job->frame.raw;
}

static BOOL unpack(HINSTANCE instance, const wchar_t *base) {
    HRSRC resource = FindResourceW(instance, MAKEINTRESOURCEW(101), RT_RCDATA);
    if (!resource) return FALSE;
    const BYTE *data = LockResource(LoadResource(instance, resource));
    DWORD left = SizeofResource(instance, resource);
    if (!data || !left) return FALSE;
    wchar_t path[MAX_PATH];
    for (size_t i = 0; i < COUNT(dirs); ++i) {
        if (!join(path, base, dirs[i]) || !CreateDirectoryW(path, NULL)) return FALSE;
    }

    BYTE *pool = VirtualAlloc(NULL, BUFFERS * BLOCK_SIZE, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
    if (!pool) return FALSE;
    struct task jobs[COUNT(blocks)] = {0};
    size_t block = 0, scheduled = 0;
    BYTE *buffer = NULL;
    DWORD position = 0, available = 0;
    BOOL ok = TRUE;
    for (size_t i = 0; ok && i < COUNT(files); ++i) {
        if (!join(path, base, files[i].name)) { ok = FALSE; break; }
        HANDLE f = CreateFileW(path, GENERIC_WRITE, 0, NULL, CREATE_NEW,
                               FILE_ATTRIBUTE_TEMPORARY, NULL);
        if (f == INVALID_HANDLE_VALUE) { ok = FALSE; break; }
        DWORD remaining = files[i].size;
        while (remaining) {
            if (!available) {
                if (block >= COUNT(blocks)) { ok = FALSE; break; }
                while (scheduled < COUNT(blocks) && scheduled < block + BUFFERS) {
                    struct task *next = &jobs[scheduled];
                    next->frame = blocks[scheduled];
                    if (next->frame.packed > left || !next->frame.raw || next->frame.raw > BLOCK_SIZE) {
                        ok = FALSE;
                        break;
                    }
                    next->source = data;
                    next->dest = pool + (scheduled % BUFFERS) * BLOCK_SIZE;
                    next->work = CreateThreadpoolWork(decode, next, NULL);
                    if (!next->work) { ok = FALSE; break; }
                    SubmitThreadpoolWork(next->work);
                    data += next->frame.packed;
                    left -= next->frame.packed;
                    ++scheduled;
                }
                if (!ok) break;
                struct task *job = &jobs[block++];
                WaitForThreadpoolWorkCallbacks(job->work, FALSE);
                if (!job->ok) { ok = FALSE; break; }
                buffer = job->dest;
                available = job->frame.raw;
                position = 0;
            }
            DWORD amount = min(remaining, available), written;
            if (!WriteFile(f, buffer + position, amount, &written, NULL) || written != amount) {
                ok = FALSE;
                break;
            }
            remaining -= written;
            position += written;
            available -= written;
        }
        if (!CloseHandle(f)) ok = FALSE;
    }
    for (size_t i = 0; i < scheduled; ++i) {
        WaitForThreadpoolWorkCallbacks(jobs[i].work, TRUE);
        CloseThreadpoolWork(jobs[i].work);
    }
    VirtualFree(pool, 0, MEM_RELEASE);
    return ok && !left && !available && block == COUNT(blocks);
}

static BOOL run_app(const wchar_t *base, DWORD *status) {
    wchar_t path[MAX_PATH];
    if (!join(path, base, L"PromptAcorn.exe")) return FALSE;
    STARTUPINFOW startup = {0};
    PROCESS_INFORMATION child;
    startup.cb = sizeof(startup);
    if (!CreateProcessW(path, NULL, NULL, NULL, FALSE, 0, NULL, base, &startup, &child))
        return FALSE;
    CloseHandle(child.hThread);
    BOOL ok = WaitForSingleObject(child.hProcess, INFINITE) == WAIT_OBJECT_0 &&
              GetExitCodeProcess(child.hProcess, status);
    CloseHandle(child.hProcess);
    return ok;
}

/* Child GPU processes can briefly retain mapped files. Only retry the paths
   in this build's manifest. Never recurse into an unknown directory. */
static void cleanup(const wchar_t *base) {
    wchar_t path[MAX_PATH];
    for (unsigned attempt = 0; attempt < 51; ++attempt) {
        if (attempt) Sleep(100);
        for (size_t i = 0; i < COUNT(files); ++i)
            if (join(path, base, files[i].name)) DeleteFileW(path);
        for (size_t i = COUNT(dirs); i > 0; --i)
            if (join(path, base, dirs[i - 1])) RemoveDirectoryW(path);
        if (RemoveDirectoryW(base)) return;
    }
}

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE previous, PWSTR args, int show) {
    (void)previous; (void)args; (void)show;
    SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_SYSTEM32);
    wchar_t root[MAX_PATH], base[MAX_PATH];
    BOOL ok = FALSE;
    DWORD status = 1;
    if (make_root(root)) {
        if (join(base, root, L"App") && CreateDirectoryW(base, NULL)) {
            ok = unpack(instance, base) && run_app(base, &status);
            cleanup(base);
        }
        RemoveDirectoryW(root);
    }
    if (!ok) {
        const BOOL zh = PRIMARYLANGID(GetUserDefaultUILanguage()) == LANG_CHINESE;
        MessageBoxW(NULL, zh ?
            L"无法启动橡果签。请检查下载文件是否完整，并确认临时目录可写且至少有 400 MB 可用空间。" :
            L"PromptAcorn could not start. Verify the download and check that the temporary folder is writable with at least 400 MB free.",
            L"PromptAcorn", MB_OK | MB_ICONERROR);
        return 1;
    }
    return (int)status;
}
