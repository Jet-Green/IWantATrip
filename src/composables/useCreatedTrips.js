import { ref, watch, onMounted, onBeforeUnmount } from 'vue'

// Each mounted tab owns its requests. A search/reload invalidates older responses.
export function useCreatedTrips({ getUserId, getFilter, fetchTrips }) {
    const allTrips = ref([])
    const query = ref(localStorage.getItem('cabinetQuery') ?? '')
    const loading = ref(false)
    const error = ref('')
    const showMoreButton = ref(false)
    let filter
    let nextPage = 1
    let generation = 0
    let scheduledReload

    async function getNextTrips() {
        if (loading.value || (nextPage > 1 && !showMoreButton.value)) return
        const requestGeneration = generation
        const requestedPage = nextPage
        const userId = getUserId()
        error.value = ''
        if (!userId) {
            error.value = 'Войдите в аккаунт, чтобы увидеть созданные туры.'
            return
        }
        loading.value = true
        try {
            const response = await fetchTrips(userId, filter, query.value, requestedPage)
            if (requestGeneration !== generation) return
            if (!Array.isArray(response?.result) || response.currentPage !== requestedPage || typeof response.hasMore !== 'boolean') {
                throw new Error('Invalid created trips response')
            }
            allTrips.value.push(...response.result)
            nextPage = requestedPage + 1
            showMoreButton.value = response.hasMore
        } catch {
            if (requestGeneration === generation) error.value = 'Не удалось загрузить туры. Попробуйте ещё раз.'
        } finally {
            if (requestGeneration === generation) loading.value = false
        }
    }

    function reloadTrips() {
        generation++
        filter = getFilter()
        nextPage = 1
        allTrips.value = []
        error.value = ''
        loading.value = false
        showMoreButton.value = false
        // A card can emit both deleteTrip and updateTrip for one operation.
        if (!scheduledReload) {
            scheduledReload = Promise.resolve().then(() => {
                scheduledReload = undefined
                return getNextTrips()
            })
        }
        return scheduledReload
    }

    watch(query, value => {
        localStorage.setItem('cabinetQuery', value)
        reloadTrips()
    }, { flush: 'sync' })
    onMounted(reloadTrips)
    onBeforeUnmount(() => { generation++; loading.value = true })

    return { allTrips, query, loading, error, showMoreButton, reloadTrips, getNextTrips, retry: getNextTrips }
}
