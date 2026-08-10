import { defineStore } from 'pinia'

export interface DirectoryItem {
  id: string
  name: string
  orderUrl: string
  lat: number
  lng: number
}

export type Restaurant = DirectoryItem
export type DirectoryKind = 'restaurants' | 'drinks'

interface DirectoryPreferences {
  customRestaurants: DirectoryItem[]
  customDrinks: DirectoryItem[]
  hiddenIds: string[]
  favoriteIds: string[]
  recentRecommendationIds: string[]
}

export const useRestaurantsStore = defineStore('restaurants', () => {
  const restaurants = ref<DirectoryItem[]>([])
  const drinks = ref<DirectoryItem[]>([])
  const customRestaurants = ref<DirectoryItem[]>([])
  const customDrinks = ref<DirectoryItem[]>([])
  const hiddenIds = ref<string[]>([])
  const favoriteIds = ref<string[]>([])
  const recentRecommendationIds = ref<string[]>([])
  const isLoading = ref(true)
  const errorMessage = ref('')
  const activeTab = ref<DirectoryKind>('restaurants')
  const recommendation = ref<DirectoryItem | null>(null)
  const STORAGE_KEY = 'dinnerPicker.directory.v1'

  const savePreferences = () => {
    if (!import.meta.client) return
    const preferences: DirectoryPreferences = {
      customRestaurants: customRestaurants.value,
      customDrinks: customDrinks.value,
      hiddenIds: hiddenIds.value,
      favoriteIds: favoriteIds.value,
      recentRecommendationIds: recentRecommendationIds.value,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences))
  }

  const loadPreferences = () => {
    if (!import.meta.client) return
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as Partial<DirectoryPreferences> | null
      if (!parsed) return
      customRestaurants.value = Array.isArray(parsed.customRestaurants) ? parsed.customRestaurants : []
      customDrinks.value = Array.isArray(parsed.customDrinks) ? parsed.customDrinks : []
      hiddenIds.value = Array.isArray(parsed.hiddenIds) ? parsed.hiddenIds : []
      favoriteIds.value = Array.isArray(parsed.favoriteIds) ? parsed.favoriteIds : []
      recentRecommendationIds.value = Array.isArray(parsed.recentRecommendationIds) ? parsed.recentRecommendationIds : []
    } catch {
      localStorage.removeItem(STORAGE_KEY)
    }
  }

  const fetchRestaurants = async () => {
    isLoading.value = true
    errorMessage.value = ''
    loadPreferences()
    const config = useRuntimeConfig()
    const base = config.app.baseURL
    try {
      const [resData, drinkData] = await Promise.all([
        $fetch<DirectoryItem[]>(`${base}restaurants.json`),
        $fetch<DirectoryItem[]>(`${base}drinks.json`)
      ])
      restaurants.value = resData || []
      drinks.value = drinkData || []
    } catch (error) {
      console.error(error)
      errorMessage.value = '餐廳資料載入失敗，請檢查網路後重試。'
    } finally {
      isLoading.value = false
    }
  }

  const sourceItems = computed(() => {
    const builtIn = activeTab.value === 'restaurants' ? restaurants.value : drinks.value
    const custom = activeTab.value === 'restaurants' ? customRestaurants.value : customDrinks.value
    return [...builtIn, ...custom]
  })

  const currentItems = computed(() => sourceItems.value.filter(item => !hiddenIds.value.includes(item.id)))
  const hiddenItems = computed(() => sourceItems.value.filter(item => hiddenIds.value.includes(item.id)))
  const processedItems = computed(() => [...currentItems.value].sort((a, b) => {
    const favoriteOrder = Number(favoriteIds.value.includes(b.id)) - Number(favoriteIds.value.includes(a.id))
    return favoriteOrder || a.name.localeCompare(b.name, 'zh-TW')
  }))

  const isFavorite = (id: string) => favoriteIds.value.includes(id)
  const isCustom = (id: string) => id.startsWith('custom-')

  const toggleFavorite = (id: string) => {
    favoriteIds.value = isFavorite(id)
      ? favoriteIds.value.filter(itemId => itemId !== id)
      : [...favoriteIds.value, id]
    savePreferences()
  }

  const hideItem = (id: string) => {
    if (!hiddenIds.value.includes(id)) hiddenIds.value = [...hiddenIds.value, id]
    favoriteIds.value = favoriteIds.value.filter(itemId => itemId !== id)
    if (recommendation.value?.id === id) recommendation.value = null
    savePreferences()
  }

  const restoreItem = (id: string) => {
    hiddenIds.value = hiddenIds.value.filter(itemId => itemId !== id)
    savePreferences()
  }

  const removeCustomItem = (id: string) => {
    customRestaurants.value = customRestaurants.value.filter(item => item.id !== id)
    customDrinks.value = customDrinks.value.filter(item => item.id !== id)
    hiddenIds.value = hiddenIds.value.filter(itemId => itemId !== id)
    favoriteIds.value = favoriteIds.value.filter(itemId => itemId !== id)
    recentRecommendationIds.value = recentRecommendationIds.value.filter(itemId => itemId !== id)
    if (recommendation.value?.id === id) recommendation.value = null
    savePreferences()
  }

  const addCustomItem = (kind: DirectoryKind, name: string, orderUrl: string) => {
    const normalizedName = name.trim()
    const normalizedUrl = orderUrl.trim()
    if (!normalizedName || !normalizedUrl) return false
    try {
      const url = new URL(normalizedUrl)
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return false
    } catch {
      return false
    }
    const item: DirectoryItem = {
      id: `custom-${generateUUID()}`,
      name: normalizedName,
      orderUrl: normalizedUrl,
      lat: 0,
      lng: 0,
    }
    if (kind === 'restaurants') customRestaurants.value = [...customRestaurants.value, item]
    else customDrinks.value = [...customDrinks.value, item]
    savePreferences()
    return true
  }

  const pickRecommendation = () => {
    const candidates = processedItems.value
    if (!candidates.length) {
      recommendation.value = null
      return
    }
    const freshCandidates = candidates.filter(item => !recentRecommendationIds.value.includes(item.id))
    const pool = freshCandidates.length ? freshCandidates : candidates
    const alternatives = recommendation.value && pool.length > 1
      ? pool.filter(item => item.id !== recommendation.value?.id)
      : pool
    recommendation.value = alternatives[Math.floor(Math.random() * alternatives.length)] ?? pool[0] ?? null
    if (recommendation.value) {
      recentRecommendationIds.value = [recommendation.value.id, ...recentRecommendationIds.value.filter(id => id !== recommendation.value?.id)].slice(0, 3)
      savePreferences()
    }
  }

  watch(activeTab, () => {
    recommendation.value = null
  })

  return {
    restaurants,
    drinks,
    customRestaurants,
    customDrinks,
    hiddenItems,
    isLoading,
    errorMessage,
    activeTab,
    recommendation,
    processedItems,
    fetchRestaurants,
    pickRecommendation,
    addCustomItem,
    toggleFavorite,
    hideItem,
    restoreItem,
    removeCustomItem,
    isFavorite,
    isCustom,
  }
})
