import Foundation

/// The one outside service: the weather at the destination.
protocol ForecastService: Sendable {
	func forecast(city: String) async throws -> String
}

#if DEMO
/// Demo builds never reach the network, so every capture shows the same weather.
struct FakeForecastService: ForecastService {
	func forecast(city: String) async throws -> String { "18° and sunny" }
}

func makeForecastService() -> any ForecastService { FakeForecastService() }
#else
struct WebForecastService: ForecastService {
	func forecast(city: String) async throws -> String {
		var url = URLComponents(string: "https://wttr.in")!
		url.path = "/" + city
		url.queryItems = [URLQueryItem(name: "format", value: "%t %C")]
		let (data, _) = try await URLSession.shared.data(from: url.url!)
		return String(decoding: data, as: UTF8.self)
	}
}

func makeForecastService() -> any ForecastService { WebForecastService() }
#endif
