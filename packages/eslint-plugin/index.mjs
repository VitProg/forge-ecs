const descriptorFactories = new Set(['component', 'numericComponent', 'tag']);
const queryCallbacks = new Set([
    'forEach',
    'forEachComponents',
    'forEachStable',
    'forEachStableComponents',
    'forEachStableEntityComponents',
    'forEachColumns',
]);
const structuralMethods = new Set([
    'add',
    'ensure',
    'set',
    'setMany',
    'addMany',
    'delete',
    'deleteMany',
    'setTag',
    'destroy',
    'destroyEntities',
    'newEntity',
    'newEntities',
    'link',
    'unlink',
    'copy',
    'copyTo',
    'copyFrom',
    'clone',
]);
const resetMethods = new Set(['reset', 'load', 'dispose']);
const factoryImports = new Map();
const importName = (node) => {
    return node?.name;
};

function memberName(node) {
    if (!node || node.type !== 'MemberExpression') {
        return undefined;
    }

    if (!node.computed && node.property.type === 'Identifier') {
        return node.property.name;
    }

    if (
        node.computed &&
        node.property.type === 'Literal' &&
        typeof node.property.value === 'string'
    ) {
        return node.property.value;
    }

    return undefined;
}

function pascalCase(value) {
    return /^[A-Z][A-Za-z0-9]*$/.test(value);
}

function descriptorRule() {
    return {
        meta: {
            type: 'problem',
            docs: {
                description:
                    'Require PascalCase names for ForgeECS component and tag descriptors.',
            },
            schema: [],
            messages: {
                pascal: 'ForgeECS descriptor binding "{{name}}" must use PascalCase.',
            },
        },
        create(context) {
            const direct = new Map();
            const namespaces = new Set();

            return {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                ImportDeclaration: (node) => {
                    if (node.source.value !== '@forge-ecs/core') {
                        return;
                    }

                    for (const specifier of node.specifiers) {
                        if (specifier.type === 'ImportSpecifier') {
                            const imported =
                                specifier.imported.name ?? specifier.imported.value;

                            if (descriptorFactories.has(imported)) {
                                direct.set(specifier.local.name, imported);
                            }
                        } else if (specifier.type === 'ImportNamespaceSpecifier') {
                            namespaces.add(specifier.local.name);
                        }
                    }
                },
                // eslint-disable-next-line @typescript-eslint/naming-convention
                VariableDeclarator: (node) => {
                    const init = node.init;

                    if (
                        !init ||
                        init.type !== 'CallExpression' ||
                        node.id.type !== 'Identifier'
                    ) {
                        return;
                    }

                    const callee = init.callee;
                    const factory =
                        callee.type === 'Identifier'
                            ? direct.get(callee.name)
                            : callee.type === 'MemberExpression' &&
                                callee.object.type === 'Identifier' &&
                                namespaces.has(callee.object.name)
                              ? memberName(callee)
                              : undefined;

                    if (
                        factory &&
                        descriptorFactories.has(factory) &&
                        !pascalCase(node.id.name)
                    ) {
                        context.report({
                            node: node.id,
                            messageId: 'pascal',
                            data: { name: node.id.name },
                        });
                    }
                },
            };
        },
    };
}

function ecsBindings(program) {
    const factories = new Map();
    const namespaces = new Set();
    const worldTypes = new Set();
    const worlds = new Set();
    const queries = new Set();

    for (const statement of program.body) {
        if (
            statement.type !== 'ImportDeclaration' ||
            statement.source.value !== '@forge-ecs/core'
        ) {
            continue;
        }

        for (const specifier of statement.specifiers) {
            if (
                specifier.type === 'ImportSpecifier' &&
                (specifier.imported.name ?? specifier.imported.value) === 'createWorld'
            ) {
                factories.set(specifier.local.name, 'createWorld');
            }

            if (specifier.type === 'ImportNamespaceSpecifier') {
                namespaces.add(specifier.local.name);
            }

            if (
                specifier.type === 'ImportSpecifier' &&
                (specifier.imported.name ?? specifier.imported.value) === 'World'
            ) {
                worldTypes.add(specifier.local.name);
            }
        }
    }

    function isCreateWorld(call) {
        if (call?.type !== 'CallExpression') {
            return false;
        }

        if (call.callee.type === 'Identifier' && factories.has(call.callee.name)) {
            return true;
        }

        return (
            call.callee.type === 'MemberExpression' &&
            call.callee.object.type === 'Identifier' &&
            namespaces.has(call.callee.object.name) &&
            memberName(call.callee) === 'createWorld'
        );
    }
    let changed = true;

    while (changed) {
        changed = false;

        for (const statement of program.body) {
            if (statement.type !== 'VariableDeclaration') {
                continue;
            }

            for (const declaration of statement.declarations) {
                if (declaration.id.type !== 'Identifier') {
                    continue;
                }

                const name = declaration.id.name;
                const init = declaration.init;

                if (!init) {
                    continue;
                }

                if (
                    isCreateWorld(init) ||
                    (init.type === 'Identifier' && worlds.has(init.name))
                ) {
                    if (!worlds.has(name)) {
                        worlds.add(name);
                        changed = true;
                    }
                }

                if (
                    init.type === 'CallExpression' &&
                    init.callee.type === 'MemberExpression' &&
                    memberName(init.callee) === 'query' &&
                    init.callee.object.type === 'Identifier' &&
                    worlds.has(init.callee.object.name)
                ) {
                    if (!queries.has(name)) {
                        queries.add(name);
                        changed = true;
                    }
                }

                if (init.type === 'Identifier' && queries.has(init.name)) {
                    if (!queries.has(name)) {
                        queries.add(name);
                        changed = true;
                    }
                }

                if (
                    init.type === 'CallExpression' &&
                    init.callee.type === 'MemberExpression' &&
                    memberName(init.callee) === 'where' &&
                    init.callee.object.type === 'Identifier' &&
                    queries.has(init.callee.object.name)
                ) {
                    if (!queries.has(name)) {
                        queries.add(name);
                        changed = true;
                    }
                }
            }
        }
    }

    const visited = new Set();
    const isWorldParameter = (parameter) => {
        if (parameter.type === 'AssignmentPattern') {
            return isWorldParameter(parameter.left);
        }

        const annotation = parameter.typeAnnotation?.typeAnnotation;

        return (
            parameter.type === 'Identifier' &&
            annotation?.type === 'TSTypeReference' &&
            annotation.typeName.type === 'Identifier' &&
            worldTypes.has(annotation.typeName.name)
        );
    };
    const visit = (node) => {
        if (!node || typeof node !== 'object' || visited.has(node)) {
            return;
        }

        visited.add(node);

        if (
            [
                'FunctionDeclaration',
                'FunctionExpression',
                'ArrowFunctionExpression',
            ].includes(node.type)
        ) {
            for (const parameter of node.params) {
                if (parameter.type === 'Identifier' && isWorldParameter(parameter)) {
                    worlds.add(parameter.name);
                }
            }
        }

        for (const [key, value] of Object.entries(node)) {
            if (key === 'parent') {
                continue;
            }

            if (Array.isArray(value)) {
                for (const child of value) {
                    visit(child);
                }
            } else if (
                value &&
                typeof value === 'object' &&
                typeof value.type === 'string'
            ) {
                visit(value);
            }
        }
    };

    visit(program);

    return { worlds, queries };
}

function callbackInfo(call, queries, worlds) {
    if (call.type !== 'CallExpression' || call.callee.type !== 'MemberExpression') {
        return undefined;
    }

    const method = memberName(call.callee);
    const receiver = call.callee.object;
    const isQuery =
        (receiver.type === 'Identifier' && queries.has(receiver.name)) ||
        (receiver.type === 'CallExpression' &&
            receiver.callee.type === 'MemberExpression' &&
            memberName(receiver.callee) === 'query' &&
            receiver.callee.object.type === 'Identifier' &&
            worlds.has(receiver.callee.object.name));

    if (!queryCallbacks.has(method) || !isQuery) {
        return undefined;
    }

    const callback = call.arguments[0];

    if (
        callback?.type !== 'ArrowFunctionExpression' &&
        callback?.type !== 'FunctionExpression'
    ) {
        return undefined;
    }

    return {
        method,
        callback,
        hasEntity: ['forEach', 'forEachStable', 'forEachStableEntityComponents'].includes(
            method,
        ),
    };
}

function queryRule({ asyncOnly = false } = {}) {
    return {
        meta: {
            type: 'problem',
            docs: {
                description: asyncOnly
                    ? 'Disallow async callbacks passed to synchronous ForgeECS query methods.'
                    : 'Disallow structural ForgeECS mutations inside stable query callbacks.',
            },
            schema: [],
            messages: asyncOnly
                ? {
                      async: 'ForgeECS query callbacks are synchronous and do not await returned promises.',
                  }
                : {
                      structural:
                          'Structural ForgeECS operation "{{method}}" runs inside a stable query callback and may invalidate traversal.',
                  },
        },
        create(context) {
            let bindings = { worlds: new Set(), queries: new Set() };
            const callbacks = [];
            const queryCallbacks = [];

            function insideCallback(node) {
                return callbacks.some((callback) => {
                    return (
                        node.range[0] > callback.range[0] &&
                        node.range[1] < callback.range[1]
                    );
                });
            }

            return {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                Program: (node) => {
                    bindings = ecsBindings(node);
                },
                // eslint-disable-next-line @typescript-eslint/naming-convention
                CallExpression: (node) => {
                    const info = callbackInfo(node, bindings.queries, bindings.worlds);

                    if (!info) {
                        return;
                    }

                    if (!asyncOnly) {
                        queryCallbacks.push(info);
                    }

                    if (asyncOnly && info.callback.async) {
                        context.report({ node: info.callback, messageId: 'async' });
                    }

                    if (!asyncOnly && info.method.startsWith('forEachStable')) {
                        callbacks.push(info.callback);
                    }
                },
                // eslint-disable-next-line @typescript-eslint/naming-convention
                'CallExpression:exit': (node) => {
                    if (
                        asyncOnly ||
                        !insideCallback(node) ||
                        node.callee.type !== 'MemberExpression'
                    ) {
                        return;
                    }

                    const method = memberName(node.callee);

                    if (!structuralMethods.has(method)) {
                        return;
                    }

                    const receiver = node.callee.object;
                    const isWorld =
                        receiver.type === 'Identifier' &&
                        bindings.worlds.has(receiver.name);
                    const isEntity = queryCallbacks.some((info) => {
                        const entityParameter = info.callback.params[0];

                        return (
                            info.hasEntity &&
                            entityParameter?.type === 'Identifier' &&
                            receiver.type === 'Identifier' &&
                            receiver.name === entityParameter.name &&
                            node.range[0] > info.callback.range[0] &&
                            node.range[1] < info.callback.range[1]
                        );
                    });

                    if (isWorld || isEntity) {
                        context.report({
                            node: node.callee.property,
                            messageId: 'structural',
                            data: { method },
                        });
                    }
                },
            };
        },
    };
}

function resetRule() {
    return {
        meta: {
            type: 'problem',
            docs: {
                description:
                    'Disallow world reset, load, or disposal inside ForgeECS query callbacks.',
            },
            schema: [],
            messages: {
                reset: 'World "{{method}}()" inside a synchronous query callback can invalidate the active traversal.',
            },
        },
        create(context) {
            let bindings = { worlds: new Set(), queries: new Set() };
            const callbacks = [];

            return {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                Program: (node) => {
                    bindings = ecsBindings(node);
                },
                // eslint-disable-next-line @typescript-eslint/naming-convention
                CallExpression: (node) => {
                    const info = callbackInfo(node, bindings.queries, bindings.worlds);

                    if (info) {
                        callbacks.push(info.callback);
                    }
                },
                // eslint-disable-next-line @typescript-eslint/naming-convention
                'CallExpression:exit': (node) => {
                    if (
                        node.callee.type !== 'MemberExpression' ||
                        node.callee.object.type !== 'Identifier' ||
                        !bindings.worlds.has(node.callee.object.name)
                    ) {
                        return;
                    }

                    const method = memberName(node.callee);

                    if (!resetMethods.has(method)) {
                        return;
                    }

                    if (
                        callbacks.some((callback) => {
                            return (
                                node.range[0] > callback.range[0] &&
                                node.range[1] < callback.range[1]
                            );
                        })
                    ) {
                        context.report({
                            node: node.callee.property,
                            messageId: 'reset',
                            data: { method },
                        });
                    }
                },
            };
        },
    };
}

const plugin = {
    meta: { name: '@forge-ecs/eslint-plugin', version: '0.1.0' },
    rules: {
        'descriptor-name': descriptorRule(),
        'no-structural-mutation-in-stable-query': queryRule(),
        'no-world-reset-in-query': resetRule(),
        'no-async-query-callback': queryRule({ asyncOnly: true }),
    },
    configs: {},
};

plugin.configs.recommended = {
    plugins: { 'forge-ecs': plugin },
    rules: {
        'forge-ecs/descriptor-name': 'error',
        'forge-ecs/no-structural-mutation-in-stable-query': 'error',
        'forge-ecs/no-world-reset-in-query': 'error',
        'forge-ecs/no-async-query-callback': 'error',
    },
};
plugin.configs.strict = plugin.configs.recommended;
export default plugin;
