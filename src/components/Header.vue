<script setup>
import { useRouter, useRoute } from "vue-router"
import { ref, watch, onMounted, computed } from "vue"
import { breakpointsTailwind, useBreakpoints } from "@vueuse/core"
import { useAuth } from "../stores/auth"
import { useLocations } from "../stores/locations"

import { useTrips } from "../stores/trips"
import { useCompanions } from "../stores/companions"
import { storeToRefs } from "pinia"

// import TripCreatorReg from "./forms/TripCreatorReg.vue";
// import LogoSvg from "../components/_explanation/LogoSvg.vue";

const userStore = useAuth()
const locationStore = useLocations()
const companionStore = useCompanions()
const tripStore = useTrips()

let breakpoints = useBreakpoints(breakpointsTailwind)
let sm = breakpoints.smaller("md")
let router = useRouter()
let route = useRoute()
let visibleDrawer = ref(false)
let { selectLocationDialog } = storeToRefs(locationStore)

let locationBar = ref(null)
let find = ref(null)
let order = ref(null)
let companion = ref(null)
let catalog = ref(null)
let auth = ref(null)

let navBtns = ref([
  { name: "Туры", url: "/trips", isActive: false },
  { name: "Маршруты", url: "/tracks-list", isActive: false },
  { name: "Афиши", url: "/poster", isActive: false },
  { name: "Гиды", url: "/guides", isActive: false },
  { name: "Экскурсии", url: "/excursions", isActive: false },
])

let locationSearchRequest = ref("")
const selectedLocationName = computed(() => locationStore.location?.shortName || "Ваш город")

function toComponentFromMenu(routName) {
  router.isReady().then(() => {
    router.push({ name: routName })
  })
  visibleDrawer.value = false
}

let drawerWidth = computed(() => {
  return sm.value ? "100%" : "30%"
})
const handleChange = async () => {
  const location = locationStore.locations.find(loc => loc._id === locationSearchRequest.value)
  if (location) await locationStore.setLocation(location)
  else await locationStore.resetLocation()
  selectLocationDialog.value = false
  tripStore.cursor = 1
  tripStore.trips = []
  await tripStore.fetchTrips()
  tripStore.catalogCursor = 1
  tripStore.catalog = []
  await tripStore.fetchCatalogTrips()
  await companionStore.fetchCompanions()
}

watch(() => locationStore.location?._id, id => {
  locationSearchRequest.value = id || ""
}, { immediate: true })

watch(
  () => route.path,
  (newPath) => {
    navBtns.value.forEach(btn => {
      btn.isActive = (btn.url === newPath)
    })
  },
  { immediate: true }   // ← важно! чтобы сработало при монтировании
)

onMounted(() => {
  if (localStorage.getItem("location")) {
    try {
      locationSearchRequest.value = JSON.parse(localStorage.getItem("location"))?._id || ""
      tripStore.location = JSON.parse(localStorage.getItem("location"))
    } catch (error) {
      localStorage.removeItem("location")
      console.log(error)
    }
  }
})
</script>

<template>
  <a-layout-header :class="{ 'home-header': route.path === '/' && locationStore.location?._id }" :style="{ position: 'fixed', zIndex: 999, width: '100%', background: 'transparent' }">
    <a-row type="flex" justify="center">
      <a-col :span="22">
        <a-row type="flex" justify="space-between">
          <a-col class="d-flex align-center">
            <img src="../assets/images/logo.webp" style="height: 60px; cursor: pointer" alt=""
              @click="toComponentFromMenu('Landing')" />
          </a-col>

          <a-col class="top_menu">
            <button type="button" ref="locationBar" class="location" @click="selectLocationDialog = !selectLocationDialog"
              aria-haspopup="dialog" :aria-expanded="selectLocationDialog">
              <span class="mdi mdi-map-marker-outline"></span>
              <span>
                {{ selectedLocationName }}
              </span>
            </button>
            <a-modal :mask="false" v-model:open="selectLocationDialog" title="Местоположение" :footer="null"
              :z-index="1010">
              <a-select aria-label="Выберите город" option-filter-prop="label" v-model:value="locationSearchRequest" style="width: 100%" @change="handleChange" show-search>
                <a-select-option value="" label="Ваш город">Ваш город</a-select-option>
                <a-select-option v-for="location of locationStore.locations" :key="location._id"
                  :value="location._id" :label="location.name">{{ location.name }}</a-select-option>
              </a-select>
            </a-modal>
          </a-col>

          <a-col class="top_menu">
            <div class="transparent-container hide-xs hide-sm hide-md hide-lg">
              <div v-for="(btn, index) of navBtns" class="nav-btn" :class="btn.isActive ? 'active' : ''"
                @click="router.push(btn.url)">
                {{ btn.name }}
              </div>
            </div>

            <div class="transparent-container">
              <!-- color: #245159; -->
              <span class="mdi mdi-menu mdi-60px"
                style="color: #FF6600; height: 40px !important; line-height: 40px; font-size: 40px; cursor: pointer"
                @click="visibleDrawer = !visibleDrawer"></span>
            </div>
          </a-col>
          <!-- <a-col class="d-flex align-center">
          </a-col> -->
        </a-row>
      </a-col>
    </a-row>

    <a-drawer placement="right" :closable="false" :open="visibleDrawer" @close="visibleDrawer = !visibleDrawer"
      :width="drawerWidth">
      <div style="text-align: right">
        <span class="mdi mdi-24px mdi-close" style="color: #245159; cursor: pointer"
          @click="visibleDrawer = !visibleDrawer"></span>
      </div>
      <div class="right-drawer">
        <div @click="toComponentFromMenu('Me')" class="route ma-8" style="text-align: center; font-weight: bold">
          <div>
            <span ref="auth" v-if="userStore.isAuth" class="mdi mdi-24px mdi-home" @click="toComponentFromMenu('Me')"
              style="cursor: pointer" cancelText="отмена">
            </span>

            <span ref="auth" v-if="!userStore.isAuth" class="mdi mdi-24px mdi-login"
              @click="toComponentFromMenu('RegForm')" style="cursor: pointer">
            </span>
          </div>
          <div class="mr-4">кабинет</div>
        </div>
        <div style="text-align: center; display: flex; flex-direction: row; margin: 10px 0;">
          <a style="height: 40px; width: 40px;" href="https://vk.com/gorodaivesi_udm" target="_blank"><img class="ma-4"
              src="../assets/icons/vk.svg" alt="" style="height: 32px; width: 32px;" /></a>

          <a style="height: 40px; width: 40px;" href="https://max.ru/join/BUKtZsgjwb2QbPWPLQl3XrzVveiJHLiApZdq_6M66w8"
            target="_blank"><img class="ma-4" src="../assets/icons/max.svg" style="height: 32px; width: 32px;"
              alt="" /></a>
        </div>
        <div style="width: 50%">
          <a-divider class="ma-0"></a-divider>
        </div>
        <div @click="toComponentFromMenu('Landing')" class="route ma-8">главная</div>
        <div @click="toComponentFromMenu('TripsPage')" class="route ma-8">найти тур</div>
        <div @click="toComponentFromMenu('CreateTripWithHelp')" class="route ma-8">заказать тур</div>
        <div @click="toComponentFromMenu('CatalogPage')" class="route ma-8">каталог</div>
        <div @click="toComponentFromMenu('CreateTripNoHelp')" class="route ma-8">создать тур</div>
        <div @click="toComponentFromMenu('SendIdea')" class="route ma-8">подать идею</div>
        <div @click="toComponentFromMenu('CompanionsPage')" class="route ma-8">попутчики</div>
        <div style="width: 50%">
          <a-divider class="ma-0"></a-divider>
        </div>
        <div class="guide">
          <!-- <h4 class="rotated-text">Гид по городу <br> <span>
            {{ selectedLocationName }}
          </span></h4> -->

          <router-link :to="{ name: 'RentalCatalog' }" class="route guide-link guide-link--rental ma-8" @click="visibleDrawer = false"><img src="../assets/images/rental-mark.svg" alt="" width="26" height="26" />Аренда инвентаря</router-link>
          <div @click="toComponentFromMenu('ExcursionsPage')" class="route ma-8">экскурсии</div>
          <div @click="toComponentFromMenu('CreateExcursion')" class="route ma-8">создать экскурсию</div>
          <div @click="toComponentFromMenu('Photos')" class="route ma-8">фотобанк</div>
          <div @click="toComponentFromMenu('Guides')" class="route ma-8">гиды</div>
          <div @click="toComponentFromMenu('CreateGuide')" class="route ma-8">добавить гида</div>
          <div @click="toComponentFromMenu('Poster')" class="route ma-8">афиши</div>
          <div @click="toComponentFromMenu('Places')" class="route ma-8">места</div>
          <div @click="toComponentFromMenu('Transport')" class="route ma-8">транспорт</div>
          <div @click="toComponentFromMenu('ToStay')" class="route ma-8">гостиницы</div>
        </div>

        <div style="width: 50%">
          <a-divider class="ma-0"></a-divider>
        </div>
        <div @click="toComponentFromMenu('Contacts')" class="route ma-8">контакты</div>
        <div @click="toComponentFromMenu('Documents')" class="route ma-8">документы</div>

        <img src="../assets/images/logo.webp" class="ma-8" style="height: 60px; cursor: pointer" alt=""
          @click="toComponentFromMenu('Landing')" />
      </div>
    </a-drawer>
  </a-layout-header>
</template>

<style lang="scss" scoped>
.ant-layout-header {
  padding: 0;

  .top_menu {
    display: flex;
    align-items: center;
    gap: 20px;
    padding-top: 10px;
    padding-bottom: 10px;
  }
}

.location {
  background-color: #ff6600;
  color: white;
  font: inherit;
  font-weight: bold;
  text-transform: none;
  border: 0;
  cursor: pointer;
  border-radius: 60px;
  // height: 100%;
  display: flex;
  align-items: center;
  padding: 15px 20px;
  line-height: 1;
  user-select: none;

  @media (min-width: 800px) {
    font-size: 16px;
  }
}

.guide-link {
  display: block;
  color: inherit;
}

.guide-link--rental {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
  line-height: 1.4;

  img { flex-shrink: 0; }
  &:focus-visible { outline: 2px solid #ff6600; outline-offset: 4px; }
}

.route {
  cursor: pointer;
  text-transform: uppercase;

  transition: all 0.3s ease;

  &:hover {
    transform: scale(1.05);
    color: #ff6600;
  }
}

// .social {
//   transform: translateY(15px);
// }

.right-drawer {
  display: flex;
  flex-direction: column;
  align-items: center;
  font-weight: 600;
}

.guide {
  text-align: center;
  background-color: rgb(235, 234, 234);
  width: 100%;
}

.transparent-container {
  background-color: rgba($color: #ffffff, $alpha: 0.4);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: 60px;
  height: 60px;
}

.home-header .transparent-container {
  background-color: transparent;
}

.nav-btn {
  display: flex;
  height: fit-content;
  color: white;
  font-weight: 600;
  background-color: #63BED8;
  border-radius: 50px;
  line-height: 1;
  padding: 14px 28px;
  cursor: pointer;
  user-select: none;

  @media (max-width: 800px) {
    font-size: 16px;
  }

  transition: all 0.25s ease-out;

  &:hover {
    transform: scale(1.02);
  }

  &.active {
    background-color: #ff6600;
    transform: scale(1.01);
  }

}
</style>
