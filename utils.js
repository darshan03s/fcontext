import clipboard from "clipboardy"
import fs from "fs/promises"
import ignore from "ignore"
import path from "path"
import readline from "readline"
import yargs from "yargs"
import { hideBin } from "yargs/helpers"
import { IMAGE_EXTS } from "./ignoredPatterns.js"

export function getArgv(initialArgv) {
    return yargs(hideBin(initialArgv))
        .scriptName("fcontext")
        .usage("Usage: $0 [folder_path] <options>")
        .command("init", "Initialize .context folder with default ignore rules for current folder")
        .command("out", "Update the .context/out file with current project context")
        .command("show-always-ignored", "Prints the patterns that will always be ignored")
        .option("write", {
            type: "string",
            describe: "Write context to a file instead of printing",
        })
        .option("ignore", {
            type: "array",
            describe: "Patterns to ignore (follows gitignore style)",
            default: [],
        })
        .coerce("ignore", (arr) =>
            arr.flatMap((v) => v.split(",")).filter(Boolean)
        )
        .option("readonly", {
            type: "array",
            describe: "Produce context for specific files",
            default: [],
        })
        .coerce("readonly", (arr) =>
            arr.flatMap((v) => v.split(",")).filter(Boolean)
        )
        .option("copy", {
            type: "boolean",
            describe: "Copies the produced context to clipboard",
            default: false,
        })
        .help()
        .parse()
}

export async function getAllItemsInFolder(folderPath) {
    return await fs.readdir(folderPath)
}

export async function getFileContent(filePath) {
    return await fs.readFile(filePath, "utf-8")
}

export async function writeFileContents(filePath, content) {
    await fs.writeFile(filePath, content, 'utf-8')
}

export async function isDir(filePath) {
    return (await fs.stat(filePath)).isDirectory()
}

export async function isFile(filePath) {
    return (await fs.stat(filePath)).isFile()
}

export function getIg(arr) {
    return ignore().add(arr);
}

async function readLinesFiltered(filePath) {
    const contents = await getFileContent(filePath)
    const contentsArr = contents.split('\n')
    const contentsArrFiltered = contentsArr
        .map(line => line.trim())
        .filter(line => line !== '' && !line.startsWith('#'))
    return contentsArrFiltered
}

export async function createFolders(filePath) {
    const directory = path.dirname(filePath);
    await fs.mkdir(directory, { recursive: true });
}

export async function folderOrFileExists(path) {
    try {
        await fs.access(path)
        return true
    } catch {
        return false
    }
}

export async function getIgnoreFileContents(filePath) {
    if (await folderOrFileExists(filePath)) {
        return await readLinesFiltered(filePath)
    } else {
        return []
    }
}

export async function getAllFilesRecursive(folderPath, ig) {
    const files = []

    async function walkDirectory(currentPath) {
        const items = await fs.readdir(currentPath)

        for (const item of items) {
            const fullPath = path.join(currentPath, item)
            const stat = await fs.stat(fullPath)

            if (stat.isDirectory()) {
                const relativePath = path.relative(folderPath, fullPath).replace(/\\/g, '/')
                if (ig.ignores(relativePath)) continue
                await walkDirectory(fullPath)
            } else if (stat.isFile()) {
                const relativePath = path.relative(folderPath, fullPath).replace(/\\/g, '/')
                if (ig.ignores(relativePath)) continue
                files.push(fullPath)
            }
        }
    }

    await walkDirectory(folderPath)
    return files
}

export function getFormattedContent(filePath, content) {
    return `${'-'.repeat(10)} BEGIN ${filePath} ${'-'.repeat(10)}\n${content.trim()}\n${'-'.repeat(10)} END ${filePath} ${'-'.repeat(10)}\n\n`
}

export async function getContextContent(files) {
    console.log(`Found ${files.length} files`)
    let outputContent = ""
    let removed = 0;

    for (const filePath of files) {
        let ext = filePath.split('.').at(-1)
        ext = "." + ext
        if (IMAGE_EXTS.includes(ext)) {
            removed = removed + 1
            continue
        }
        try {
            const content = await getFileContent(filePath)
            const formattedContent = getFormattedContent(filePath, content)
            outputContent += formattedContent

        } catch (error) {
            console.log(error.message)
            process.exit(0)
        }
    }

    return { outputContent, filesReadCount: files.length - removed }
}

export function input(inputStr) {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    })

    return new Promise((resolve) => {
        rl.question(inputStr, (answer) => {
            rl.close()
            resolve(answer)
        })
    })
}

export async function copyToClipboard(content) {
    await clipboard.write(content)
    console.log("Copied to clipboard")
}