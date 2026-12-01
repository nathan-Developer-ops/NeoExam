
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

function obfuscate(code, moduleMode = false) {
    return Obfuscator.obfuscate(code, {
        ...options,
        sourceType: moduleMode ? 'module' : 'script'
    }).getObfuscatedCode();
}

function copyFolder(source, destination) {
    fs.mkdirSync(destination, { recursive: true });

    for (const item of fs.readdirSync(source, {
        withFileTypes: true
    })) {
        if ([
            '.git',
            '.vercel',
            'node_modules',
            'dist'
        ].includes(item.name)) continue;

        if ([
            'build.cjs',
            'package.json',
            'package-lock.json',
            'yarn.lock',
            'pnpm-lock.yaml'
        ].includes(item.name)) continue;

        const from = path.join(source, item.name);
        const to = path.join(destination, item.name);

        if (item.isDirectory()) {
            copyFolder(from, to);
        } else if (item.isFile()) {
            fs.copyFileSync(from, to);
        }
    }
}

function processHTML(file) {
    const html = fs.readFileSync(file, 'utf8');
    const document = parse5.parse(html);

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
                ? typeAttr.value.toLowerCase().split(';')[0].trim()
                : '';

            const allowed = [
                '',
                'module',
                'text/javascript',
                'application/javascript',
                'text/ecmascript',
                'application/ecmascript'
            ];

            if (!hasSrc && allowed.includes(type)) {
                const textNode = node.childNodes.find(
                    child => child.nodeName === '#text'
                );

                if (textNode && textNode.value.trim()) {
                    textNode.value = obfuscate(
                        textNode.value,
                        type === 'module'
                    );

                    console.log('[INLINE]', file);
                }
            }
        }

        for (const child of node.childNodes || []) {
            visit(child);
        }
    }

    visit(document);

    fs.writeFileSync(
        file,
        parse5.serialize(document),
        'utf8'
    );
}

function processFiles(directory) {
    for (const item of fs.readdirSync(directory, {
        withFileTypes: true
    })) {
        const file = path.join(directory, item.name);

        if (item.isDirectory()) {
            processFiles(file);
            continue;
        }

        if (/\.js$/i.test(item.name)) {
            fs.writeFileSync(
                file,
                obfuscate(fs.readFileSync(file, 'utf8'))
            );

            console.log('[JS]', file);
        }

        if (/\.js\.map$/i.test(item.name)) {
            fs.unlinkSync(file);
        }

        if (/\.html?$/i.test(item.name)) {
            processHTML(file);
        }
    }
}

console.log('Starting Nathan Auto Obfuscator...');

copyFolder(ROOT, DIST);
processFiles(DIST);

console.log('Obfuscation completed!');
console.log('Deployment folder: dist');
  
