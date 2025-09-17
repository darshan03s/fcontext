#!/usr/bin/env node
import { getAllFilesRecursive, getIgnoreFileContents, createFolders, writeFileContents, folderOrFileExists, getContextContent, getIg, input, copyToClipboard, getArgv } from "./utils.js"
import path from "path"
import { COMMONLY_IGNORED, EXTRA_IGNORED } from "./ignoredPatterns.js"
import { encoding_for_model } from "tiktoken"

const argv = getArgv(process.argv)

const ALWAYS_IGNORED = [...EXTRA_IGNORED, ...COMMONLY_IGNORED]
const CONTEXT_DIR_NAME = ".context"
const READIGNORE_FILE_NAME = ".readignore"
const OUT_FILE_NAME = "out"

const encoder = encoding_for_model("gpt-5");

function printTokensCount(text) {
    const tokenCount = encoder.encode(text).length
    console.log(`Tokens count[tiktoken(gpt-5)] : ${tokenCount}`)
}

async function main() {
    //
    // fcontext init
    //
    if (argv._[0] === "init") {
        try {
            const contextDirPath = CONTEXT_DIR_NAME
            const readIgnorePath = path.join(contextDirPath, READIGNORE_FILE_NAME)
            await createFolders(readIgnorePath)
            const gitignoreContentsArr = await getIgnoreFileContents(".gitignore")
            const ignoredUnion = [...new Set([...gitignoreContentsArr, ...ALWAYS_IGNORED])]
            const readIgnoreContents = ignoredUnion.join("\n")
            await writeFileContents(readIgnorePath, readIgnoreContents)
            console.log("Created .context")
            console.log("Consider adding .context to .gitignore")
            process.exit(0)
        } catch (err) {
            console.error(`Could not create .context \n ${err.message}`)
            process.exit(1)
        }
    }

    //
    // fcontext out
    //
    else if (argv._[0] === "out") {
        if (!(await folderOrFileExists(CONTEXT_DIR_NAME))) {
            console.log("Run fcontext init first")
            process.exit(0)
        }

        try {
            const contextDirPath = CONTEXT_DIR_NAME
            const readIgnorePath = path.join(contextDirPath, READIGNORE_FILE_NAME)
            const readignoreContentsArr = await getIgnoreFileContents(readIgnorePath)
            const ig = getIg(readignoreContentsArr)
            const outFilePath = path.join(contextDirPath, OUT_FILE_NAME)
            const folderPath = "."

            const files = await getAllFilesRecursive(folderPath, ig)
            const { outputContent, filesReadCount } = await getContextContent(files)
            console.log(`Writing ${filesReadCount} files, ${outputContent.length} characters to ${outFilePath}`)
            await writeFileContents(outFilePath, outputContent)
            console.log(`Updated ${path.join(contextDirPath, OUT_FILE_NAME)}`)
            printTokensCount(outputContent)
            if (argv.copy) {
                await copyToClipboard(outputContent)
            }
            process.exit(0)
        } catch (err) {
            console.error(`Unable to update files in .context \n ${err.message}`)
            process.exit(1)
        }
    }

    //
    // fcontext show-always-ignored
    //
    else if (argv._[0] === "show-always-ignored") {
        for (let ig of ALWAYS_IGNORED) {
            console.log(ig)
        }
        process.exit(0)
    }

    //
    // fcontext --readonly
    //
    if (argv.readonly && argv.readonly.length > 0) {
        const files = argv.readonly
        for (let file of files) {
            if (!(await folderOrFileExists(file))) {
                console.error(`File ${file} does not exist`)
                process.exit(0)
            }
        }

        const { outputContent, filesReadCount } = await getContextContent(files)
        if (argv.readonly && argv.write) {
            const outFilePath = argv.write
            await createFolders(outFilePath)
            console.log(`Writing ${filesReadCount} files, ${outputContent.length} characters to ${outFilePath}`)
            await writeFileContents(outFilePath, outputContent)
            printTokensCount(outputContent)
            if (argv.copy) {
                await copyToClipboard(outputContent)
            }
            process.exit(0)
        }

        console.log(outputContent)
        if (argv.copy) {
            await copyToClipboard(outputContent)
        }
        process.exit(0)
    }

    //
    // default behavior (with --write or print)
    //
    const folderPath = argv._[0] || "."

    if (argv.write) {
        const outFilePath = argv.write
        let ans = "Y"
        ans = await input(`Write ${path.basename(folderPath)} context to ${outFilePath} ? [Y/n]  `)
        if (ans.toLowerCase() === "n") {
            process.exit(0)
        }

        const gitignoreContentsArr = await getIgnoreFileContents(path.join(folderPath, ".gitignore"))
        const cliIgnored = argv.ignore || []
        const ignoredUnion = [...new Set([...gitignoreContentsArr, ...ALWAYS_IGNORED, ...cliIgnored])]
        ignoredUnion.push(outFilePath)

        const files = await getAllFilesRecursive(folderPath, getIg(ignoredUnion))
        const { outputContent, filesReadCount } = await getContextContent(files)
        await createFolders(outFilePath)
        console.log(`Writing ${filesReadCount} files, ${outputContent.length} characters to ${outFilePath}`)
        printTokensCount(outputContent)
        await writeFileContents(outFilePath, outputContent)
        if (argv.copy) {
            await copyToClipboard(outputContent)
        }
        process.exit(0)
    } else {
        const gitignoreContentsArr = await getIgnoreFileContents(path.join(folderPath, ".gitignore"))
        const cliIgnored = argv.ignore || []
        const ignoredUnion = [...new Set([...gitignoreContentsArr, ...ALWAYS_IGNORED, ...cliIgnored])]
        const files = await getAllFilesRecursive(folderPath, getIg(ignoredUnion))
        const { outputContent, filesReadCount } = await getContextContent(files)
        console.log(outputContent)
        console.log(`Found ${outputContent.length} characters from ${filesReadCount} files`)
        printTokensCount(outputContent)
        if (argv.copy) {
            await copyToClipboard(outputContent)
        }
        process.exit(0)
    }
}

try {
    await main()
} catch (err) {
    console.log("Usage: fcontext [folder_path] <options>")
    console.error(err.message)
    process.exit(0)
}