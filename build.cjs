
const fs = require('fs');
const path = require('path');

const Obfuscator = require('javascript-obfuscator');
const parse5 = require('parse5');

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');

const options = {
    compact: true,
    stringArray: true,
    stringArrayThreshold: 0.75,
    controlFlowFlattening: false,
    deadCodeInjection: false,
    renameGlobals: false,
    selfDefending: false
};

// Files and folders excluded from deployment.
const excluded = [
    '.git',
    '.vercel',
    'node_modules',
    'dist',
    'indexcadangan.html',
    'build.cjs',
    'package.json',
    'package-lock.json',
    'yarn.lock',
    'pnpm-lock.yaml'
];

// JavaScript obfuscation.
function obfuscate(code, moduleMode = false) {
    return Obfuscator.obfuscate(code, {
        ...options,
        sourceType: moduleMode ? 'module' : 'script'
    }).getObfuscatedCode();
}

// Copy original files into dist.
function copyFolder(source, destination) {
    fs.mkdirSync(destination, {
        recursive: true
    });

    const items = fs.readdirSync(source, {
        withFileTypes: true
    });

    for (const item of items) {
        if (excluded.includes(item.name)) {
            continue;
        }

        const from = path.join(source, item.name);
        const to = path.join(destination, item.name);

        if (item.isDirectory()) {
            copyFolder(from, to);
        } else if (item.isFile()) {
            fs.copyFileSync(from, to);
        }
    }
}

// Process inline JavaScript in HTML.
function processHTML(file) {
    const html = fs.readFileSync(file, 'utf8');
    const document = parse5.parse(html);

    let count = 0;

    function visit(node) {
        if (node.tagName === 'script') {
            const attrs = node.attrs || [];

            const hasSrc = attrs.some(
                attr => attr.name === 'src'
            );

            const typeAttr = attrs.find(
                attr => attr.name === 'type'
            );

            const type = typeAttr
                ? typeAttr.value.toLowerCase()
                    .split(';')[0].trim()
                : '';

            const allowedTypes = [
                '',
                'module',
                'text/javascript',
                'application/javascript',
                'text/ecmascript',
                'application/ecmascript'
            ];

            if (!hasSrc && allowedTypes.includes(type)) {
                const textNode = node.childNodes.find(
                    child => child.nodeName === '#text'
                );

                if (textNode && textNode.value.trim()) {
                    textNode.value = obfuscate(
                        textNode.value,
                        type === 'module'
                    );

                    count++;
                }
            }
        }

        for (const child of node.childNodes || []) {
            visit(child);
        }

        if (node.content) {
            visit(node.content);
        }
    }

    visit(document);

    fs.writeFileSync(
        file,
        parse5.serialize(document),
        'utf8'
    );

    console.log(
        `[HTML] ${path.relative(DIST, file)} | ${count} inline scripts`
    );
}

// Process JavaScript and HTML files.
function processFiles(directory) {
    const items = fs.readdirSync(directory, {
        withFileTypes: true
    });

    for (const item of items) {
        const file = path.join(directory, item.name);

        if (item.isDirectory()) {
            processFiles(file);
            continue;
        }

        if (/\.(js|mjs)$/i.test(item.name)) {
            const code = fs.readFileSync(file, 'utf8');

            const isModule = /\.mjs$/i.test(item.name);

            fs.writeFileSync(
                file,
                obfuscate(code, isModule),
                'utf8'
            );

            console.log(
                `[JS] ${path.relative(DIST, file)}`
            );

            continue;
        }

        if (/\.js\.map$/i.test(item.name)) {
            fs.unlinkSync(file);
            continue;
        }

        if (/\.html?$/i.test(item.name)) {
            processHTML(file);
        }
    }
}

// Main build process.
function main() {
    console.log('');
    console.log('==============================');
    console.log(' NATHAN AUTO OBFUSCATOR');
    console.log('==============================');

    if (!fs.existsSync(path.join(ROOT, 'index.html'))) {
        throw new Error('index.html tidak ditemukan!');
    }

    if (fs.existsSync(DIST)) {
        fs.rmSync(DIST, {
            recursive: true,
            force: true
        });
    }

    console.log('[1/3] Copying original files...');

    copyFolder(ROOT, DIST);

    console.log('[2/3] Obfuscating JavaScript...');

    processFiles(DIST);

    console.log('[3/3] Build completed!');

    console.log('');
    console.log('Original GitHub files: SAFE');
    console.log('Excluded: indexcadangan.html');
    console.log('Output directory: dist/');
    console.log('==============================');
}

try {
    main();
} catch (error) {
    console.error('BUILD FAILED:', error);
    process.exit(1);
}
