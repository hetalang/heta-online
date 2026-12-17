import { Builder, HetaLevelError, Logger } from 'heta-compiler/web';
import packageFile from 'heta-compiler/package';
import YAML from 'js-yaml';

const contactMessage = `
 +-------------------------------------------------------------------+
 | Internal "Heta compiler" error, contact the developers.           |
 | Create an issue: ${packageFile.bugs.url} |
 | or mail to: ${packageFile.bugs.email}                                      |
 +-------------------------------------------------------------------+
`;

function writeConsole(value) {
    postMessage({action: 'console', value});
}

self.onmessage = ({data: {files}}) => {
    const outputDict = Object.create(null);
    const logger = new Logger().addTransport((level, message, context) => {
        if (level === 'debug') return;

        //const code = context?.diagnosticCode ? `[${context.diagnosticCode}] ` : '';
        const filename = context?.filename ? ` (${context.filename})` : '';
        writeConsole(`[${level}]\t${message}${filename}\n`);
    });

    writeConsole('heta build\n');

    try {
        const declaration = readDeclaration(files);
        const builder = new Builder(declaration, (filename) => {
            if (!Object.hasOwn(files, filename)) {
                const error = new Error(`Module "${filename}" was not found.`);
                // ModuleSystem reports ENOENT from the read handler as UNAVAILABLE_MODULE.
                error.code = 'ENOENT';
                throw error;
            }
            return Buffer.from(files[filename]);
        }, (filename, content) => {
            outputDict[filename] = Buffer.from(content, 'utf-8');
        }, logger);
        builder.run();

        if (logger.hasErrors) {
            writeConsole('Compilation ERROR! See logs.\n');
            postMessage({action: 'finished', dict: outputDict});
        } else {
            writeConsole('Compilation OK!\n');
            postMessage({action: 'stop', dict: outputDict});
        }
    } catch (error) {
        if (error instanceof HetaLevelError) {
            logger.error(error.message, error.opt);
            writeConsole('STOP!\n');
        } else {
            writeConsole(contactMessage + '\n' + error.stack + '\n');
        }
    }

    writeConsole('\n$ ');
};

function readDeclaration(files) {
    const filename = ['platform.json', 'platform.yml', 'platform'].find(
        (name) => Object.hasOwn(files, name)
    );
    if (!filename) {
        writeConsole('No declaration file, running with defaults...\n');
        return {};
    }

    writeConsole(`Running compilation with declaration file "${filename}"...\n`);
    try {
        const text = new TextDecoder().decode(files[filename]);
        const declaration = YAML.load(text);
        if (!declaration || typeof declaration !== 'object' || Array.isArray(declaration)) {
            throw new Error('Declaration must be an object.');
        }
        return declaration;
    } catch (error) {
        throw new HetaLevelError(`Wrong format of declaration file. ${error.message}`, {
            diagnosticCode: 'INVALID_DECLARATION_FILE',
            filename
        });
    }
}
