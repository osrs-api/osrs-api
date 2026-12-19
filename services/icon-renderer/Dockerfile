FROM eclipse-temurin:25-jdk AS build
WORKDIR /src
COPY . .
RUN ./gradlew --no-daemon test installDist

FROM eclipse-temurin:25-jre
COPY --from=build /src/build/install/icon-renderer /opt/icon-renderer
ENV JAVA_OPTS="-Xmx1g"
ENTRYPOINT ["/opt/icon-renderer/bin/icon-renderer"]
