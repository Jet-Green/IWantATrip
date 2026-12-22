<script setup>
import { ref, watch, onMounted } from "vue";
import { useAuth } from "../stores/auth";
import { useRouter, useRoute, RouterView } from "vue-router";
import { message } from "ant-design-vue";
import BackButton from "../components/BackButton.vue";
import { breakpointsTailwind, useBreakpoints } from "@vueuse/core";
import TripService from "../service/TripService";
import ExcursionService from "../service/ExcursionService";
import PlaceService from "../service/PlaceService";
import TrackService from "../service/TrackService";
import GuideService from "../service/GuideService";
import PhotosService from "../service/PhotosService";
import CompanionService from "../service/CompanionService";


const userStore = useAuth();
const router = useRouter();
const route = useRoute();

let breakpoints = useBreakpoints(breakpointsTailwind);
let sm = breakpoints.smaller("md");
let isCreator = userStore.user.tinkoffContract || false
let isPlaceCreator = userStore.user.tinkoffContract || false
// let isGuide = userStore.user.roles.includes('guide')
let isTasksManager = userStore.user.roles.includes('tasksManager')
let isAdmin = userStore.user.roles.includes('admin')
let isManager = userStore.user.roles.includes('manager')

// чтобы не сбрасывалось при обновлении
let current = ref([route.path]);

let showBookingNotifications = ref(false)

let moderationCounts = ref({
  trips: null,
  companions: null,
  excursions: null,
  places: null,
  tracks: null,
  guides: null,
  photos: null,
})

const open = ref(true);


let cab = ref(null);
let tur = ref(null);
let companions = ref(null);
let crm = ref(null);
let cabinetGuide = ref(null)

const logOut = () => {
  userStore.logout();
  router.push("/");
};

// Пользователь вошёл через VK без почты — просим указать настоящую:
// на неё приходят билеты и уведомления о покупках
const emailModalOpen = ref(userStore.needRealEmail());
const newEmail = ref("");
const emailSaving = ref(false);

async function saveRealEmail() {
  if (!/^\S+@\S+\.\S+$/.test(newEmail.value.trim())) {
    message.error("Введите корректную почту");
    return;
  }
  emailSaving.value = true;
  const result = await userStore.setEmail(newEmail.value.trim());
  emailSaving.value = false;
  if (result.success) {
    message.success("Почта сохранена!");
    emailModalOpen.value = false;
  }
}
watch(current, (newRout) => {

  router.push(newRout[0])
})
watch(() => route.path, (newRoute) => {
  current.value[0] = newRoute
})

const toArrayLength = (value) => {
  if (Array.isArray(value)) {
    return value.length
  }

  return 0
}

const fetchModerationCounts = async () => {
  const results = await Promise.allSettled([
    TripService.findForModeration(),
    CompanionService.getCompanionsOnModeration(),
    ExcursionService.getExcursionsOnModeration(),
    PlaceService.getAll(1, { isModerated: false, isRejected: false }),
    TrackService.getAll(1, { isModerated: false, isRejected: false }),
    GuideService.getGuides(1, { search: "", isModerated: false, isRejected: false, isHidden: false }),
    PhotosService.findPhotosOnModeration(),
  ])

  const [tripsRes, companionsRes, excursionsRes, placesRes, tracksRes, guidesRes, photosRes] = results

  moderationCounts.value = {
    trips: tripsRes.status === "fulfilled" ? toArrayLength(tripsRes.value?.data) : 0,
    companions: companionsRes.status === "fulfilled" ? toArrayLength(companionsRes.value?.data) : 0,
    excursions: excursionsRes.status === "fulfilled" ? toArrayLength(excursionsRes.value?.data) : 0,
    places: placesRes.status === "fulfilled" ? toArrayLength(placesRes.value?.data) : 0,
    tracks: tracksRes.status === "fulfilled" ? toArrayLength(tracksRes.value?.data?.tracks) : 0,
    guides: guidesRes.status === "fulfilled" ? toArrayLength(guidesRes.value?.data) : 0,
    photos: photosRes.status === "fulfilled" ? toArrayLength(photosRes.value?.data) : 0,
  }
}

onMounted(async () => {
  if (isAdmin || isManager) {
    await fetchModerationCounts()
  }
})
</script>

<template>
  <div style="background-color: white !important;">
    <BackButton></BackButton>

    <a-modal v-model:open="emailModalOpen" title="Укажите вашу почту" :closable="true" :maskClosable="false">
      <p>
        Вы вошли через VK ID, и у нас нет вашей почты. На неё приходят билеты,
        чеки и уведомления о покупках — пожалуйста, укажите её.
      </p>
      <a-input v-model:value="newEmail" placeholder="email@email.com" size="large" type="email"
        @pressEnter="saveRealEmail" />
      <template #footer>
        <a-button type="primary" :loading="emailSaving" @click="saveRealEmail">Сохранить</a-button>
      </template>
    </a-modal>


    <a-row type="flex" justify="center">
      <a-col :xs="22" :sm="16">
        <h2>
          Кабинет
          <MdiIcon @click="logOut()" style="cursor: pointer; float: right" name="logout" size="24px" />
        </h2>
      </a-col>
    </a-row>
    <a-row type="flex" justify="center">
      <a-col :xs="22" :lg="16" class="mb-8">
        <a-menu v-model:selectedKeys="current" mode="horizontal">
          <a-menu-item key="/cabinet/me">
            <span ref='cab' v-if=!sm>О пользователе</span>
            <MdiIcon v-else style="color: #245159; " name="account-outline" size="24px" />
          </a-menu-item>
          <a-menu-item key="/cabinet/my-orders">
            <span v-if=!sm>Мои заказы</span>
            <span v-else class="mdi mdi-24px mdi-receipt-text-outline" style="color: #245159; "></span>
          </a-menu-item>
          <a-menu-item key="/cabinet/my-photobank/on-moderation">
            <span v-if=!sm>Фотобанк</span>
            <span v-else class="mdi mdi-24px mdi-image-multiple-outline" style="color: #245159;"></span>
          </a-menu-item>
          <a-menu-item key="/cabinet/my-companions">
            <span ref='companions' v-if=!sm>Попутчики</span>
            <MdiIcon v-else style="color: #245159; " name="human-capacity-decrease" size="24px" />
          </a-menu-item>
          <a-sub-menu key="sub1">
            <template #title>
              <span ref='tur' v-if=!sm>Туры</span>
              <MdiIcon v-else style="color: #245159; " name="map-outline" size="24px" />
            </template>
            <a-menu-item v-if="isCreator" key="/cabinet/created-trips">Созданные</a-menu-item>
            <a-menu-item key="/cabinet/bought-trips">Купленные</a-menu-item>
            <a-menu-item key="/cabinet/booking-trips">Заказанные</a-menu-item>
            <a-menu-item v-if="isCreator" key="/calc">Калькулятор</a-menu-item>
            <a-menu-item v-if="isCreator" key="/cabinet/find-buyer">Найти покупателя</a-menu-item>
          </a-sub-menu>
          <a-menu-item key="/cabinet/excursions">
            <span v-if=!sm>Экскурсии</span>
            <MdiIcon v-else style="color: #245159;" name="account-group" size="24px" />
          </a-menu-item>
          <a-menu-item key="/cabinet/cabinet-guides">
            <span ref='cabinetGuide' v-if=!sm>Гиды</span>
            <MdiIcon v-else style="color: #245159; " name="nature-people" size="24px" />
          </a-menu-item>
          <a-menu-item key="/cabinet/my-places">
            <span v-if=!sm>Места</span>
            <MdiIcon v-else style="color: #245159;" name="map-marker-outline" size="24px" />
          </a-menu-item>
          <a-menu-item key="/cabinet/my-tracks">
            <span v-if=!sm>Маршруты</span>
            <MdiIcon v-else style="color: #245159;" name="routes" size="24px" />
          </a-menu-item>
          <a-sub-menu key="sub4" v-if="isTasksManager || isCreator">
            <template #title>
              <span ref='crm' v-if=!sm>CRM</span>
              <MdiIcon v-else style="color: #245159; " name="calendar-check-outline" size="24px" />
            </template>
            <a-menu-item key="/cabinet/tasks">Задачи</a-menu-item>
            <a-menu-item v-if="isCreator" key="/cabinet/partners">Партнеры</a-menu-item>

          </a-sub-menu>



          <a-menu-item key="/cabinet/booking-notifications" v-if="showBookingNotifications">
            <span v-if=!sm>Заказы</span>
            <MdiIcon v-else style="color: #245159; " name="hand-wave-outline" size="24px" />
          </a-menu-item>
          <a-sub-menu key="sub2" v-if="isAdmin || isManager">


            <template #title>
              <span v-if=!sm>Админ</span>
              <MdiIcon v-else style="color: #245159; cursor: pointer" name="cog-outline" size="24px" />
            </template>
            <a-sub-menu key="sub01">

              <template #title>
                Модерация
              </template>
              <a-menu-item key="/cabinet/moderation-trips/not-moderated-trips">
                <span class="moderation-menu-item">
                  Туры
                  <a-badge
                    v-if="moderationCounts.trips > 0"
                    class="moderation-count-badge"
                    :count="moderationCounts.trips"
                  />
                </span>
              </a-menu-item>
              <a-menu-item key="/cabinet/catalog-trips-moderation/on-moderation">Каталог</a-menu-item>
              <a-menu-item key="/cabinet/moderation-companions">
                <span class="moderation-menu-item">
                  Попутчики
                  <a-badge
                    v-if="moderationCounts.companions > 0"
                    class="moderation-count-badge"
                    :count="moderationCounts.companions"
                  />
                </span>
              </a-menu-item>
              <a-menu-item key="/cabinet/moderation-excursions">
                <span class="moderation-menu-item">
                  Экскурсии
                  <a-badge
                    v-if="moderationCounts.excursions > 0"
                    class="moderation-count-badge"
                    :count="moderationCounts.excursions"
                  />
                </span>
              </a-menu-item>
              <a-menu-item key="/cabinet/moderation-places/on-moderation">
                <span class="moderation-menu-item">
                  Места
                  <a-badge
                    v-if="moderationCounts.places > 0"
                    class="moderation-count-badge"
                    :count="moderationCounts.places"
                  />
                </span>
              </a-menu-item>
              <a-menu-item key="/cabinet/moderation-tracks/on-moderation">
                <span class="moderation-menu-item">
                  Маршруты
                  <a-badge
                    v-if="moderationCounts.tracks > 0"
                    class="moderation-count-badge"
                    :count="moderationCounts.tracks"
                  />
                </span>
              </a-menu-item>
              <a-menu-item key="/cabinet/moderation-guides/on-moderation">
                <span class="moderation-menu-item">
                  Гиды
                  <a-badge
                    v-if="moderationCounts.guides > 0"
                    class="moderation-count-badge"
                    :count="moderationCounts.guides"
                  />
                </span>
              </a-menu-item>
              <a-menu-item key="/cabinet/moderation-photos/not-moderated-photos">
                <span class="moderation-menu-item">
                  Фотобанк
                  <a-badge
                    v-if="moderationCounts.photos > 0"
                    class="moderation-count-badge"
                    :count="moderationCounts.photos"
                  />
                </span>
              </a-menu-item>
            </a-sub-menu>
            <a-menu-item key="/cabinet/orders">Заказы</a-menu-item>
            <a-menu-item v-if="isAdmin" key="/cabinet/interface">Интерфейс</a-menu-item>
            <a-menu-item v-if="isAdmin" key="/cabinet/city-hero">Фоны городов</a-menu-item>
            <a-sub-menu key="sub02">

              <template #title>
                Сервисы
              </template>
              <a-menu-item key="/cabinet/transport">Транспорт</a-menu-item>
            </a-sub-menu>
            <a-menu-item v-if="isAdmin" key="/cabinet/management">Управление</a-menu-item>

            <a-sub-menu key="sub3" v-if="isAdmin">

              <template #title>
                Договоры
              </template>

              <a-menu-item key="/cabinet/admin-contracts-list">Список</a-menu-item>
            </a-sub-menu>

            <a-menu-item v-if="isManager" key="/cabinet/determinate-winner">
              Розыгрыш
            </a-menu-item>
          </a-sub-menu>
        </a-menu>

      </a-col>
      <a-col :xs="22" :lg="16">
        <RouterView />

      </a-col>
    </a-row>

  </div>
</template>

<style lang="scss" scoped>
.moderation-menu-item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.moderation-count-badge {
  :deep(.ant-badge-count) {
    background: #ff4d00;
    color: #fff !important;
    min-width: 16px;
    height: 16px;
    line-height: 16px;
    padding: 0 5px;
    font-size: 10px;
    font-weight: 700;
    box-shadow: 0 0 0 1px rgba(255, 77, 0, 0.35);
  }
}
</style>
