import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { createRenderer, h, nextTick } = require('vue')
// Import through Node's CJS bridge, matching the runtime used by the renderer.
globalThis.__paginationVue = require('vue')
const source = (await readFile(new URL('../src/composables/useCreatedTrips.js', import.meta.url), 'utf8'))
    .replace("import { ref, watch, onMounted, onBeforeUnmount } from 'vue'", 'const { ref, watch, onMounted, onBeforeUnmount } = globalThis.__paginationVue')
const { useCreatedTrips } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
const { parse, compileScript } = require('@vue/compiler-sfc')
const renderer = createRenderer({
    createElement: tag => ({ tag, children: [], props: {} }),
    createText: text => ({ text }), createComment: text => ({ comment: text }),
    setText: (node, text) => { node.text = text }, setElementText: (node, text) => { node.text = text },
    parentNode: node => node.parent, nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null,
    patchProp: (node, key, prev, value) => { node.props[key] = value },
    insert(node, parent, anchor) {
        if (node.parent) this.remove(node)
        node.parent = parent
        const index = anchor ? parent.children.indexOf(anchor) : -1
        parent.children.splice(index < 0 ? parent.children.length : index, 0, node)
    },
    remove(node) { if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1) }
})
const flush = async () => { await Promise.resolve(); await Promise.resolve(); await nextTick() }
const response = (page, hasMore, name = `trip-${page}`) => ({ result: [{ _id: name }], currentPage: page, hasMore })
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
const walk = node => [node, ...(node.children ?? []).flatMap(walk)]

for (const tab of ['ActiveTrips', 'ArchivedTrips', 'CreatedTripsOnModeration']) {
    test(`${tab}: rendered UI pages, retry, search race and card events`, async () => {
        globalThis.localStorage = { value: 'saved', getItem() { return this.value }, setItem(key, value) { this.value = value } }
        const calls = []
        let pending, fail = false
        const store = { async getCreatedTripsInfoByUserId(id, filter, search, page) {
            calls.push({ id, filter, search, page })
            if (pending) { const result = pending; pending = undefined; return result.promise }
            if (fail) { fail = false; throw new Error('test network error') }
            return response(page, page < 3, `${search}-${page}`)
        } }
        const { descriptor } = parse(await readFile(new URL(`../src/components/_cabinet/${tab}.vue`, import.meta.url), 'utf8'))
        const compiled = compileScript(descriptor, { id: tab, inlineTemplate: true }).content
            .replace(/^import .* from ["']vue["'];?$/gm, line => line.replace(/^import \{(.*)\} from ["']vue["'];?$/, (_, names) => `const {${names.replace(/ as /g, ': ')}} = Vue;`))
            .replace(/^import .*$/gm, '')
            .replace('export default', 'return')
            .replace(/src: _imports_\d+/g, 'src: "loading.webp"')
        const CabinetTrip = { props: ['trip'], emits: ['deleteTrip', 'updateTrip'], setup(props, { emit }) { return () => h('card', { trip: props.trip, onDelete: () => { emit('deleteTrip'); emit('updateTrip') }, onUpdate: () => emit('updateTrip') }) } }
        const Component = new Function('Vue', 'CabinetTrip', 'useAuth', 'useTrips', 'useCreatedTrips', compiled)(require('vue'), CabinetTrip, () => ({ user: { _id: 'safe-user' } }), () => store, useCreatedTrips)
        const root = { children: [] }
        const app = renderer.createApp(Component)
        for (const tag of ['a-row', 'a-col', 'a-button', 'a-input']) app.component(tag, { inheritAttrs: false, setup(_, { attrs, slots }) { return () => h(tag, attrs, slots.default?.()) } })
        app.mount(root)
        await flush()
        const nodes = tag => walk(root).filter(node => node.tag === tag)
        const button = text => nodes('a-button').find(node => walk(node).some(part => part.text === text))
        assert.equal(calls.length, 1, 'saved query must not load twice')
        assert.equal(calls[0].search, 'saved')
        assert.equal(nodes('card').length, 1)
        if (tab === 'ActiveTrips') { assert.deepEqual(calls[0].filter.isModerated, { $eq: true }); assert.ok(calls[0].filter.start.$gte) }
        if (tab === 'ArchivedTrips') assert.ok(calls[0].filter.start.$lte)
        if (tab === 'CreatedTripsOnModeration') assert.deepEqual(calls[0].filter, { isModerated: { $eq: false } })
        fail = true
        button('Ещё').props.onClick(); button('Ещё').props.onClick()
        await flush()
        assert.equal(calls.length, 2, 'double click must be ignored')
        assert.ok(button('Повторить'))
        assert.equal(nodes('card').length, 1)
        button('Повторить').props.onClick(); await flush()
        button('Ещё').props.onClick(); await flush()
        assert.deepEqual(calls.map(call => call.page), [1, 2, 2, 3])
        assert.equal(nodes('card').length, 3)
        assert.equal(button('Ещё'), undefined)
        const slow = deferred(); pending = slow
        nodes('a-input')[0].props['onUpdate:value']('old'); await flush()
        nodes('a-input')[0].props['onUpdate:value']('new'); await flush()
        slow.resolve(response(1, true, 'stale')); await flush()
        assert.deepEqual(nodes('card').map(node => node.props.trip._id), ['new-1'])
        assert.equal(calls.at(-1).page, 1)
        nodes('a-input')[0].props['onUpdate:value'](''); await flush()
        assert.equal(calls.at(-1).search, '')
        assert.equal(calls.at(-1).page, 1)
        const before = calls.length
        nodes('card')[0].props.onDelete(); await flush()
        assert.equal(calls.length, before + 1, 'delete/update pair coalesces')
        nodes('card')[0].props.onUpdate(); await flush()
        assert.equal(calls.at(-1).page, 1)
        assert.equal(nodes('card').length, 1)
        const last = deferred(); pending = last
        nodes('card')[0].props.onUpdate(); await flush()
        app.unmount(); last.resolve(response(1, true)); await flush()
    })
}
