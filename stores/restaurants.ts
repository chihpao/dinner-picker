import { defineStore } from 'pinia'

export interface DirectoryItem {
  id: string
  name: string
  orderUrl: string
  lat: number
  lng: number
}

export type Restaurant = DirectoryItem

export const useRestaurantsStore = defineStore('restaurants', () => {
  const restaurants = ref<DirectoryItem[]>([])
  const drinks = ref<DirectoryItem[]>([])
  const isLoading = ref(true)
  const errorMessage = ref('')
  const activeTab = ref<'restaurants' | 'drinks'>('restaurants')
  const recommendation = ref<DirectoryItem | null>(null)

  const fetchRestaurants = async () => {
    isLoading.value = true
    errorMessage.value = ''
    const config = useRuntimeConfig()
    const base = config.app.baseURL
    try {
      const [resData, drinkData] = await Promise.all([
        $fetch<DirectoryItem[]>(`${base}restaurants.json`),
        $fetch<DirectoryItem[]>(`${base}drinks.json`)
      ])
      restaurants.value = resData || []
      drinks.value = drinkData || []
    } catch (e) {
      console.error(e)
      errorMessage.value = '餐廳資料載入失敗，請檢查網路後重試。'
    } finally {
      isLoading.value = false
    }
  }

  const currentItems = computed(() => {
    return activeTab.value === 'restaurants' ? restaurants.value : drinks.value
  })

  const processedItems = computed(() => currentItems.value)

  const pickRecommendation = () => {
    const candidates = processedItems.value
    if (!candidates.length) {
      recommendation.value = null
      return
    }
    const alternatives = recommendation.value && candidates.length > 1
      ? candidates.filter(item => item.id !== recommendation.value?.id)
      : candidates
    recommendation.value = alternatives[Math.floor(Math.random() * alternatives.length)] ?? candidates[0] ?? null
  }

  watch(activeTab, () => {
    recommendation.value = null
  })

  return {
    restaurants,
    drinks,
    isLoading,
    errorMessage,
    activeTab,
    recommendation,
    processedItems,
    fetchRestaurants,
    pickRecommendation,
  }
})
