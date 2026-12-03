const assert = require('node:assert/strict');
const { test } = require('node:test');
const handler = require('../api/itinerary.js');

const candidate = {
    id: '["Taj Mahal","Uttar Pradesh"]',
    name: 'Taj Mahal',
    town: 'Agra',
    state: 'Uttar Pradesh',
    region: 'North',
    category: 'Heritage & history',
    story: 'A marble monument in Agra.',
    best: 'October–March'
};

const requestEvent = (overrides = {}) => ({
    method: 'POST',
    body: {
        mood: 'history',
        days: 2,
        region: '',
        language: 'English',
        notes: '',
        candidates: [candidate]
    },
    ...overrides
});

const invokeHandler = async request => {
    const response = {
        headers: {},
        setHeader(name, value) {
            this.headers[name] = value;
        },
        end(body) {
            this.body = body;
        }
    };
    await handler(request, response);
    return {
        statusCode: response.statusCode,
        headers: response.headers,
        body: response.body
    };
};

const withEnvironment = async (values, operation) => {
    const previous = Object.fromEntries(Object.keys(values).map(name => [name, process.env[name]]));
    for (const [name, value] of Object.entries(values)) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
    }
    try {
        return await operation();
    } finally {
        for (const [name, value] of Object.entries(previous)) {
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        }
    }
};

const withFetch = async (mockFetch, operation) => {
    const previousFetch = global.fetch;
    global.fetch = mockFetch;
    try {
        return await operation();
    } finally {
        global.fetch = previousFetch;
    }
};

test('rejects unsupported methods and malformed request bodies', async () => {
    const wrongMethod = await invokeHandler(requestEvent({ method: 'GET' }));
    const invalidBody = await invokeHandler(requestEvent({ body: '{invalid json' }));

    assert.equal(wrongMethod.statusCode, 405);
    assert.equal(wrongMethod.headers.Allow, 'POST');
    assert.equal(invalidBody.statusCode, 400);
});

test('returns a clear configuration response without calling the provider when the API key is missing', async () => {
    for (const apiKey of [undefined, '   ']) {
        await withEnvironment({ OPENAI_API_KEY: apiKey }, async () => {
            await withFetch(async () => {
                throw new Error('The provider must not be called without an API key.');
            }, async () => {
                const response = await invokeHandler(requestEvent());
                const result = JSON.parse(response.body);

                assert.equal(response.statusCode, 503);
                assert.match(result.error, /OPENAI_API_KEY/);
            });
        });
    }
});

test('returns a validated itinerary from the configured provider', async () => {
    const plan = {
        title: 'A history-filled weekend',
        overview: 'Begin with Agra’s most recognised monument.',
        stops: [{ placeId: candidate.id, day: 1, reason: 'Explore the guide-listed monument.' }]
    };
    let providerRequest;

    await withEnvironment({
        OPENAI_API_KEY: ' test-key ',
        OPENAI_MODEL: ' test-model '
    }, async () => {
        await withFetch(async (url, options) => {
            providerRequest = { url, options };
            return {
                ok: true,
                json: async () => ({
                    choices: [{ message: { content: JSON.stringify(plan) } }]
                })
            };
        }, async () => {
            const response = await invokeHandler(requestEvent());
            const result = JSON.parse(response.body);

            assert.equal(response.statusCode, 200);
            assert.deepEqual(result.plan, plan);
        });
    });

    assert.equal(providerRequest.url, 'https://api.openai.com/v1/chat/completions');
    assert.equal(providerRequest.options.method, 'POST');
    assert.equal(providerRequest.options.headers.Authorization, 'Bearer test-key');
    assert.equal(JSON.parse(providerRequest.options.body).model, 'test-model');
});

test('rejects provider output that references a destination outside the guide', async () => {
    await withEnvironment({ OPENAI_API_KEY: 'test-key', OPENAI_MODEL: undefined }, async () => {
        await withFetch(async () => ({
            ok: true,
            json: async () => ({
                choices: [{
                    message: {
                        content: JSON.stringify({
                            title: 'Invalid plan',
                            overview: 'This plan includes an unknown destination.',
                            stops: [{ placeId: 'not-in-the-guide', day: 1, reason: 'Unsupported destination.' }]
                        })
                    }
                }]
            })
        }), async () => {
            const response = await invokeHandler(requestEvent());
            const result = JSON.parse(response.body);

            assert.equal(response.statusCode, 502);
            assert.match(result.error, /outside the guide/);
        });
    });
});

test('reports a timeout while reading the provider response', async () => {
    await withEnvironment({ OPENAI_API_KEY: 'test-key' }, async () => {
        await withFetch(async () => ({
            ok: true,
            json: async () => {
                const error = new Error('Request aborted.');
                error.name = 'AbortError';
                throw error;
            }
        }), async () => {
            const previousConsoleError = console.error;
            const loggedErrors = [];
            console.error = (...args) => loggedErrors.push(args);
            try {
                const response = await invokeHandler(requestEvent());
                const result = JSON.parse(response.body);

                assert.equal(response.statusCode, 504);
                assert.match(result.error, /took too long/);
                assert.equal(loggedErrors.length, 1);
            } finally {
                console.error = previousConsoleError;
            }
        });
    });
});
