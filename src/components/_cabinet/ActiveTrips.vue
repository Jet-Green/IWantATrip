<script setup>
import CabinetTrip from "../cards/CabinetTrip.vue";
import { useAuth } from "../../stores/auth.js";
import { useTrips } from "../../stores/trips.js";
import { useCreatedTrips } from "../../composables/useCreatedTrips.js";

const userStore = useAuth();
const tripStore = useTrips();
const { allTrips, loading, query, error, showMoreButton, reloadTrips, getNextTrips, retry } = useCreatedTrips({
    getUserId: () => userStore.user?._id,
    getFilter: () => ({
        isModerated: { $eq: true },
        start: { $gte: Date.now() }
    }),
    fetchTrips: (...args) => tripStore.getCreatedTripsInfoByUserId(...args)
});
</script>
<template>
    <div>
        <a-input aria-label="Поиск созданных туров" v-model:value="query" placeholder="поиск" allow-clear />
    </div>
    <a-col :span="24" v-if="loading && !allTrips.length" class="d-flex justify-center">
        <img src="../../assets/images/founddog.webp" alt="Загрузка туров" style="height: 150px;">
    </a-col>
    <a-col :span="24" v-else>
        <a-row :gutter="[8, 8]" class="mt-8" v-if="allTrips.length > 0">
            <a-col :lg="8" :sm="12" :xs="24" v-for="trip of allTrips" :key="trip._id">
                <CabinetTrip :trip="trip"
                    :actions="['delete', 'info', 'copy', 'hide', 'edit', 'addDate', 'addLocation', 'transports', 'editComment', 'addAdditionalService']"
                    @deleteTrip="reloadTrips" @updateTrip="reloadTrips" />
            </a-col>

        </a-row>
        <a-row :lg="8" :sm="12" :xs="24" v-else-if="!error">
            Нет туров
        </a-row>
        <a-row v-if="error" role="alert">
            <a-col :span="24">
                <p>{{ error }}</p>
                <a-button :loading="loading" @click="retry">Повторить</a-button>
            </a-col>
        </a-row>
        <a-row v-if="showMoreButton && !error">
            <a-col :span="24">
                <div class="justify-center d-flex ma-16">
                    <a-button :loading="loading" :disabled="loading" @click="getNextTrips">Ещё</a-button>
                </div>
            </a-col>
        </a-row>

    </a-col>
</template>
<style></style>
