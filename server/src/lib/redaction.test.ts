import { describe, expect, test } from 'bun:test'
import { redactRequest, redactText } from '@/lib/redaction'

const R = '<redacted>'

const hidden: [string, string, string][] = [
  ['a query in a URL that starts with a variable', '{{baseUrl}}/x?token=sample&page=2', `{{baseUrl}}/x?token=${R}&page=2`],
  ['a query with a longer name', '/x?access_token=sample', `/x?access_token=${R}`],
  ['a user and password in a URL', 'https://admin:sample@example.test/x', `https://${R}:${R}@example.test/x`],
  ['a token used as the user of a URL', 'https://sample@example.test/x', `https://${R}@example.test/x`],
  ['a bearer header written as text', 'Authorization: Bearer sample', `Authorization: Bearer ${R}`],
  ['a quoted value with spaces', 'password = "two words"', `password = "${R}"`],
  ['an unquoted value with spaces', 'password: two words\nport: 80', `password: ${R}\nport: 80`],
  ['a name that only starts with a sensitive word', 'secretKey=sample', `secretKey=${R}`],
  ['a reference with a literal after it', 'token: {{a}}sample', `token: ${R}`],
  ['a password with spaces in JSON', '{"password":"two words"}', `{"password":"${R}"}`],
  ['a longer name in JSON', '{"secretKey":"sample"}', `{"secretKey":"${R}"}`],
  ['an object under a sensitive name', '{"auth_token":{"value":"sample"}}', `{"auth_token":"${R}"}`],
  ['a number under a sensitive name', '{"password":1234}', `{"password":"${R}"}`],
  ['a secret inside another JSON value', '{"next":"/x?token=sample"}', `{"next":"/x?token=${R}"}`],
  ['every pair of a cookie header', 'Cookie: a=sample; b=sample', `Cookie: ${R}`],
  ['JSON held by a JSON string', JSON.stringify({ example: '{"auth_token":{"value":"sample"}}' }), JSON.stringify({ example: `{"auth_token":"${R}"}` })],
  ['a password with a semicolon', 'password: sample;sample', `password: ${R}`],
  ['a password with a comma and an ampersand', 'password=sample,sample&sample', `password=${R}`],
  ['a password with a brace', 'password: sample}sample', `password: ${R}`],
  ['a password with a quote', "password: sample'sample", `password: ${R}`],
  ['a password in a connection string', 'Password=sample;sample;Server=db', `Password=${R};Server=db`],
  ['a literal behind a reference and a semicolon', 'token: {{a}};sample', `token: ${R}`],
  ['a cookie with a quoted value', 'Cookie: a="sample"; b=sample; HttpOnly', `Cookie: ${R}`],
  ['an unknown object under a sensitive name that has a type', '{"token":{"type":"string","data":"sample"}}', `{"token":"${R}"}`],
  ['the values a schema carries', '{"password":{"type":"string","example":"sample"}}', `{"password":{"type":"string","example":"${R}"}}`],
]

const kept = [
  '{"properties":{"token":{"description":"Sent by the client"}}}',
  'const id = response.data.token;',
  '{{baseUrl}}/x?token={{t}}&page=2',
  '-H "Authorization: Bearer {{t}}" -H "Accept: */*"',
  'Use `token: {{t}}`.',
  'Send token: {{accessToken}} in the header.',
  '{"token_type":"Bearer"}',
  '{"secret":{"$ref":"#/components/schemas/Secret"},"token":{"type":["string","null"]}}',
  '{{baseUrl}}/x?token={{accessToken}}',
  'https://{{user}}:{{password}}@example.test/x',
  'token: {{accessToken}}',
  'Authorization: Bearer {{accessToken}}',
  '{ "token": "{{accessToken}}", "id": 12345678901234567890 }',
  '{"password":{"type":"string","minLength":8},"hasToken":false,"secret":null}',
  'Lists the orders of the caller. Ask admin@example.test for access.',
  '',
]

describe('redactText', () => {
  test.each(hidden)('hides %s', (_name, input, output) => {
    expect(redactText(input)).toBe(output)
  })

  test.each(kept)('leaves %p as written', (input) => {
    expect(redactText(input)).toBe(input)
  })

  test('keeps what follows a value that ends at a delimiter', () => {
    expect(redactText('const token = sample;\n{ password: sample, user: 1 }')).toBe(`const token = ${R};\n{ password: ${R}, user: 1 }`)
    expect(redactText('-H "token: sample" -v')).toBe(`-H "token: ${R}" -v`)
  })

  test('takes the marker of the caller', () => {
    expect(redactText('token=sample', '***')).toBe('token=***')
  })
})

describe('redactRequest', () => {
  test('hides every literal secret of a request and keeps the rest', () => {
    const request = {
      id: 'r1',
      name: 'Sign in',
      url: '{{baseUrl}}/login?api_key=sample',
      body: '{"password":"sample"}',
      bodyVariables: '{"password":"sample"}',
      headers: [{ id: 'h1', name: 'X-Api-Key', value: 'sample' }, { id: 'h2', name: 'Accept', value: 'application/json' }, { id: 'h3', name: 'Referer', value: '/x?token=sample' }],
      deprecationReason: 'password: sample',
      params: [{ id: 'p1', name: 'token', value: '{{accessToken}}' }],
      auth: { type: 'basic', username: 'sample', password: 'sample' },
      responses: [{ id: 'a', statusCode: '200', description: 'token=sample', content: [{ id: 'c', schema: '{"properties":{"token":{"type":"string","default":"sample"}}}', example: '{"accessToken":"sample"}' }] }],
      openApiSchemas: { Login: { properties: { password: { type: 'string', default: 'sample' } } } },
    }

    const safe = redactRequest(request)

    expect(JSON.stringify(safe)).not.toContain('sample')
    expect(safe).toMatchObject({ id: 'r1', name: 'Sign in', url: `{{baseUrl}}/login?api_key=${R}`, auth: { username: R, password: R } })
    expect(safe.headers[1].value).toBe('application/json')
    expect(safe.params[0].value).toBe('{{accessToken}}')
    expect(request.auth.password).toBe('sample')
  })
})
