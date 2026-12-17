FROM eclipse-temurin:17-jdk AS build
WORKDIR /src
COPY . .
RUN ./gradlew --no-daemon installDist

FROM eclipse-temurin:17-jre
COPY --from=build /src/build/install/icon-renderer /opt/icon-renderer
ENV JAVA_OPTS="-Xmx1g"
ENTRYPOINT ["/opt/icon-renderer/bin/icon-renderer"]
